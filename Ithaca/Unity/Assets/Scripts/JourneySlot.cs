using System;
using System.IO;

// One checkpoint per game directory. Stages 1..5 are combat, rescue,
// escort, passage and completion. Stage zero means no readable checkpoint.
public sealed class JourneySlot
{
    public int Stage { get; private set; }
    public bool Veteran { get; private set; }
    public bool Available { get; private set; }

    const byte Version = 1;
    readonly string file;
    enum Record { Missing, Damaged, Current, Newer }

    public JourneySlot(string directory)
    {
        try
        {
            if (!string.IsNullOrWhiteSpace(directory))
                file = Path.Combine(Path.GetFullPath(directory), "journey.sav");
        }
        catch (Exception) { file = null; }
        Reload();
    }

    // Opening this short-lived lock also checks that the directory is writable.
    // All inspection and replacement happens under the same exclusive handle.
    FileStream OpenSlot()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        return new FileStream(file + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite,
                              FileShare.None, 1, FileOptions.DeleteOnClose);
    }

    // IT HA | revision | stage | difficulty | two Fletcher check bytes.
    static void CheckBytes(byte[] bytes)
    {
        int a = 0, b = 0;
        for (int i = 0; i < 7; i++)
        {
            a = (a + bytes[i]) % 255;
            b = (b + a) % 255;
        }
        bytes[7] = (byte)a;
        bytes[8] = (byte)b;
    }

    static Record Read(string path, out byte[] bytes)
    {
        bytes = new byte[9];
        try
        {
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                // Inspect the stable header before imposing this version's length.
                for (int i = 0; i < 5; i++)
                {
                    int value = stream.ReadByte();
                    if (value < 0) return Record.Damaged;
                    bytes[i] = (byte)value;
                }
                if (bytes[0] != 'I' || bytes[1] != 'T' || bytes[2] != 'H' || bytes[3] != 'A')
                    return Record.Damaged;
                if (bytes[4] > Version) return Record.Newer;
                if (bytes[4] != Version || stream.Length != bytes.Length) return Record.Damaged;
                for (int i = 5; i < bytes.Length; i++)
                {
                    int value = stream.ReadByte();
                    if (value < 0) return Record.Damaged;
                    bytes[i] = (byte)value;
                }
            }
        }
        catch (FileNotFoundException) { return Record.Missing; }
        if (bytes[5] < 1 || bytes[5] > 5 || bytes[6] > 1) return Record.Damaged;
        byte first = bytes[7], second = bytes[8];
        CheckBytes(bytes);
        return bytes[7] == first && bytes[8] == second ? Record.Current : Record.Damaged;
    }

    public bool Reload()
    {
        Stage = 0;
        Veteran = Available = false;
        if (file == null) return false;
        try
        {
            using (OpenSlot())
            {
                Record main = Read(file, out var current);
                Record backup = Read(file + ".bak", out var previous);
                if (main == Record.Newer || backup == Record.Newer) return false;
                Available = true;
                if (main != Record.Current)
                {
                    if (backup != Record.Current) return false;
                    current = previous;
                }
                Stage = current[5];
                Veteran = current[6] == 1;
                return true;
            }
        }
        catch (Exception)
        {
            Stage = 0;
            Veteran = Available = false;
            return false;
        }
    }

    public bool Save(int stage, bool veteran) => Write(stage,veteran,false);
    public bool Advance(int stage, bool veteran) => Write(stage,veteran,true);

    bool Write(int stage, bool veteran, bool keepProgress)
    {
        if (file == null || stage < 1 || stage > 5) return false;
        try
        {
            using (OpenSlot())
            {
                // Another build may have saved since the menu opened.
                Record main = Read(file, out byte[] current);
                Record backup = Read(file + ".bak", out byte[] previous);
                if (main == Record.Newer || backup == Record.Newer)
                {
                    Available = false;
                    return false;
                }
                if (keepProgress)
                {
                    var best = main==Record.Current ? current : backup==Record.Current ? previous : null;
                    if (best!=null && best[5]>stage)
                    {
                        Stage=best[5];
                        Veteran=best[6]==1;
                        Available=true;
                        return true;
                    }
                }
                byte[] data = { 73, 84, 72, 65, Version, (byte)stage, (byte)(veteran ? 1 : 0), 0, 0 };
                CheckBytes(data);
                string temp = file + ".tmp";
                try
                {
                    using (var writer = new FileStream(temp, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        writer.Write(data, 0, data.Length);
                        writer.Flush(true);
                    }
                    // Never replace a good backup with a damaged primary.
                    if (main == Record.Missing) File.Move(temp, file);
                    else File.Replace(temp, file, main == Record.Current ? file + ".bak" : null);
                }
                finally
                {
                    try { File.Delete(temp); } catch (Exception) { }
                }
            }
            Stage = stage;
            Veteran = veteran;
            Available = true;
            return true;
        }
        catch (Exception)
        {
            Available = false;
            return false;
        }
    }
}
