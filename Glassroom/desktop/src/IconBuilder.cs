using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

// Store several sizes to keep the small notification-area glyph legible.
internal static class IconBuilder
{
    private static void Main(string[] args)
    {
        int[] sizes = { 16, 20, 24, 32, 48, 64, 128, 256 };
        using (var writer = new BinaryWriter(File.Create(args[0])))
        {
            writer.Write((short)0);
            writer.Write((short)1);
            writer.Write((short)sizes.Length);
            int start = 6 + 16 * sizes.Length;
            foreach (int size in sizes)
            {
                byte[] data = Render(size);
                writer.Write((byte)size);
                writer.Write((byte)size);
                writer.Write((short)0);
                writer.Write((short)1);
                writer.Write((short)32);
                writer.Write(data.Length);
                writer.Write(start);
                long next = writer.BaseStream.Position;
                writer.BaseStream.Position = start;
                writer.Write(data);
                start += data.Length;
                writer.BaseStream.Position = next;
            }
        }
    }

    private static byte[] Render(int size)
    {
        using (var image = new Bitmap(size, size))
        using (var graphics = Graphics.FromImage(image))
        using (var tile = new GraphicsPath())
        using (var heart = new GraphicsPath())
        using (var dark = new SolidBrush(Color.FromArgb(28, 17, 42)))
        using (var violet = new LinearGradientBrush(new Point(28, 23), new Point(62, 82),
            Color.FromArgb(241, 222, 255), Color.FromArgb(169, 126, 255)))
        using (var data = new MemoryStream())
        {
            graphics.SmoothingMode = SmoothingMode.AntiAlias;
            graphics.ScaleTransform(size / 100f, size / 100f);
            tile.AddArc(2, 2, 41, 41, 180, 90);
            tile.AddArc(57, 2, 41, 41, 270, 90);
            tile.AddArc(57, 57, 41, 41, 0, 90);
            tile.AddArc(2, 57, 41, 41, 90, 90);
            tile.CloseFigure();
            graphics.FillPath(dark, tile);
            heart.AddBezier(50, 35, 27, 6, -7, 39, 50, 81);
            heart.AddBezier(50, 81, 107, 39, 73, 6, 50, 35);
            graphics.FillPath(violet, heart);
            graphics.FillPolygon(dark, new Point[] {
                new Point(52, 24), new Point(38, 54), new Point(51, 54),
                new Point(45, 77), new Point(63, 46), new Point(50, 46),
                new Point(60, 24)
            });
            if (size >= 32)
            {
                graphics.FillPolygon(Brushes.White, new Point[] {
                    new Point(25, 61), new Point(27, 68), new Point(33, 70), new Point(27, 72),
                    new Point(25, 79), new Point(23, 72), new Point(17, 70), new Point(23, 68)
                });
                graphics.FillPolygon(Brushes.White, new Point[] {
                    new Point(74, 11), new Point(77, 22), new Point(86, 25), new Point(77, 28),
                    new Point(74, 39), new Point(71, 28), new Point(62, 25), new Point(71, 22)
                });
            }
            image.Save(data, ImageFormat.Png);
            return data.ToArray();
        }
    }
}
