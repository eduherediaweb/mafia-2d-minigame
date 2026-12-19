# Dependency-free static file server for local development.
# Usage: powershell -ExecutionPolicy Bypass -File tools/serve.ps1 [-Port 8123]
# Serves the repository root over http://localhost:<port>/ (ES modules need http).

param(
  [int]$Port = 8123,
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$syncMusic = Join-Path $PSScriptRoot 'sync-music.ps1'
if (Test-Path $syncMusic -PathType Leaf) {
  & $syncMusic -Root $Root
}

Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Collections.Generic;

public class TinyHttpServer
{
    static string root;
    static Dictionary<string, string> mime;

    public static void Start(int port, string rootDir)
    {
        root = Path.GetFullPath(rootDir);
        mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".js",   "text/javascript; charset=utf-8" },
            { ".css",  "text/css; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".png",  "image/png" },
            { ".webp", "image/webp" },
            { ".svg",  "image/svg+xml" },
            { ".ico",  "image/x-icon" },
            { ".mp3",  "audio/mpeg" },
            { ".ogg",  "audio/ogg" },
            { ".wav",  "audio/wav" },
            { ".mp4",  "video/mp4" },
            { ".m4a",  "audio/mp4" },
            { ".flac", "audio/flac" },
            { ".md",   "text/plain; charset=utf-8" }
        };

        var listener = new TcpListener(IPAddress.Loopback, port);
        listener.Start();
        Console.WriteLine("Serving " + root + " at http://localhost:" + port + "/");
        while (true)
        {
            var client = listener.AcceptTcpClient();
            ThreadPool.QueueUserWorkItem(delegate(object state) { Handle((TcpClient)state); }, client);
        }
    }

    static void Handle(TcpClient client)
    {
        try
        {
            using (client)
            {
                var stream = client.GetStream();
                stream.ReadTimeout = 5000;
                stream.WriteTimeout = 5000;
                var reader = new StreamReader(stream, Encoding.ASCII, false, 1024, true);
                var requestLine = reader.ReadLine();
                if (requestLine == null) return;

                string line;
                string rangeHeader = null;
                while (!string.IsNullOrEmpty(line = reader.ReadLine()))
                {
                    if (line.StartsWith("Range:", StringComparison.OrdinalIgnoreCase))
                    {
                        rangeHeader = line.Substring(6).Trim();
                    }
                }

                var parts = requestLine.Split(' ');
                var method = parts.Length > 0 ? parts[0] : "GET";
                var isHead = string.Equals(method, "HEAD", StringComparison.OrdinalIgnoreCase);
                var target = parts.Length > 1 ? parts[1] : "/";
                var pathOnly = target.Split('?')[0];
                var rel = Uri.UnescapeDataString(pathOnly).TrimStart('/');
                if (rel.Length == 0) rel = "index.html";

                string full = "";
                try { full = Path.GetFullPath(Path.Combine(root, rel)); } catch { }
                try { if (full.Length > 0 && Directory.Exists(full)) full = Path.Combine(full, "index.html"); } catch { }

                string status;
                string type;
                string extraHeaders = "";
                byte[] body;

                if (full.Length > 0 &&
                    full.StartsWith(root, StringComparison.OrdinalIgnoreCase) &&
                    File.Exists(full))
                {
                    var ext = Path.GetExtension(full);
                    type = mime.ContainsKey(ext) ? mime[ext] : "application/octet-stream";
                    var total = new FileInfo(full).Length;
                    long start = 0;
                    long end = total - 1;
                    bool unsatisfiable = false;
                    bool hasRange = total > 0 && TryParseRange(rangeHeader, total, out start, out end, out unsatisfiable);
                    if (rangeHeader != null && total == 0) unsatisfiable = true;
                    if (unsatisfiable)
                    {
                        status = "416 Range Not Satisfiable";
                        body = new byte[0];
                        extraHeaders = "Accept-Ranges: bytes\r\n" +
                                       "Content-Range: bytes */" + total + "\r\n";
                    }
                    else if (hasRange)
                    {
                        status = "206 Partial Content";
                        body = ReadFileRange(full, start, end - start + 1);
                        extraHeaders = "Accept-Ranges: bytes\r\n" +
                                       "Content-Range: bytes " + start + "-" + end + "/" + total + "\r\n";
                    }
                    else
                    {
                        status = "200 OK";
                        body = File.ReadAllBytes(full);
                        extraHeaders = "Accept-Ranges: bytes\r\n";
                    }
                }
                else
                {
                    status = "404 Not Found";
                    type = "text/plain; charset=utf-8";
                    body = Encoding.UTF8.GetBytes("404 Not Found: " + rel);
                }

                var header = "HTTP/1.1 " + status + "\r\n" +
                             "Content-Type: " + type + "\r\n" +
                             "Content-Length: " + body.Length + "\r\n" +
                             extraHeaders +
                             "Cache-Control: no-store\r\n" +
                             "Connection: close\r\n\r\n";
                var headerBytes = Encoding.ASCII.GetBytes(header);
                stream.Write(headerBytes, 0, headerBytes.Length);
                if (!isHead && body.Length > 0)
                {
                    stream.Write(body, 0, body.Length);
                }
                stream.Flush();
            }
        }
        catch
        {
            // A dropped connection must never kill the listener.
        }
    }

    static bool TryParseRange(string header, long length, out long start, out long end, out bool unsatisfiable)
    {
        start = 0;
        end = length - 1;
        unsatisfiable = false;
        if (string.IsNullOrEmpty(header)) return false;
        string value = header.Trim();
        if (!value.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) return false;
        string spec = value.Substring(6).Trim();
        int comma = spec.IndexOf(',');
        if (comma >= 0) spec = spec.Substring(0, comma).Trim();
        int dash = spec.IndexOf('-');
        if (dash < 0) return false;
        string first = spec.Substring(0, dash).Trim();
        string last = spec.Substring(dash + 1).Trim();
        long a, b;
        if (first.Length == 0)
        {
            if (last.Length == 0 || !long.TryParse(last, out b) || b <= 0)
            {
                unsatisfiable = true;
                return true;
            }
            if (b > length) b = length;
            start = Math.Max(0, length - b);
            end = length - 1;
            return true;
        }
        if (!long.TryParse(first, out a)) return false;
        if (a < 0 || a >= length)
        {
            unsatisfiable = true;
            return true;
        }
        if (last.Length == 0) b = length - 1;
        else if (!long.TryParse(last, out b)) return false;
        if (b < a)
        {
            unsatisfiable = true;
            return true;
        }
        if (b >= length) b = length - 1;
        start = a;
        end = b;
        return true;
    }

    static byte[] ReadFileRange(string path, long start, long count)
    {
        byte[] buffer = new byte[count];
        using (var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        {
            file.Seek(start, SeekOrigin.Begin);
            int read = 0;
            while (read < count)
            {
                int next = file.Read(buffer, read, (int)Math.Min(count - read, int.MaxValue));
                if (next <= 0) break;
                read += next;
            }
            if (read != count)
            {
                byte[] shortened = new byte[read];
                Buffer.BlockCopy(buffer, 0, shortened, 0, read);
                return shortened;
            }
        }
        return buffer;
    }
}
"@ -Language CSharp

[TinyHttpServer]::Start($Port, $Root)
