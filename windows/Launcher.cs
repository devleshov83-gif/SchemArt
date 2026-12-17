using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Launcher
{
    [STAThread]
    static int Main()
    {
        try
        {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            foreach (string file in new[] {"index.html", "model.js", "views.js", "editor.js", "wires.js", "exports.js", "drafts.js", "shared-devices.js", "kos-face.js", "step.js", "occt-local.js"})
                if (!File.Exists(Path.Combine(root, file)))
                    throw new Exception("Не найден " + file + ". Распакуйте архив целиком.");

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string profile = Path.Combine(local, @"SchemArt\EdgeProfile");
            string url = new Uri(Path.Combine(root, "index.html")).AbsoluteUri;
            foreach (string folder in new[] {"ProgramFiles(x86)", "ProgramW6432", "ProgramFiles", "LOCALAPPDATA"})
            {
                string path = Environment.GetEnvironmentVariable(folder);
                if (String.IsNullOrEmpty(path)) continue;
                string edge = Path.Combine(path, @"Microsoft\Edge\Application\msedge.exe");
                if (!File.Exists(edge)) continue;
                Process.Start(new ProcessStartInfo(edge,
                    "--no-first-run --user-data-dir=\"" + profile + "\" --app=\"" + url + "\"")
                    { UseShellExecute = false });
                return 0;
            }
            throw new Exception("Microsoft Edge не найден. Откройте index.html в браузере.");
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "SchemArt", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
