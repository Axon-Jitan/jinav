// Reads registered Shell icons in a bounded child process; never launches an app.
import { spawn } from "node:child_process";
import { z } from "zod";
import type { AppEntry } from "../../shared/config";
export const shellIconScript = `$ErrorActionPreference='Stop'; Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices;
public static class JinavShellIcon {
 [StructLayout(LayoutKind.Sequential)] public struct Size { public int cx,cy; }
 [ComImport,Guid("BCC18B79-BA16-442F-80C4-8A59C30C463B"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
 interface ImageFactory { [PreserveSig] int GetImage(Size size,uint flags,out IntPtr bitmap); }
 [DllImport("shell32.dll",CharSet=CharSet.Unicode,PreserveSig=true)] static extern int SHCreateItemFromParsingName(string path,IntPtr context,ref Guid iid,[MarshalAs(UnmanagedType.Interface)] out ImageFactory item);
 [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr bitmap);
 [StructLayout(LayoutKind.Sequential)] struct NativeBitmap { public int type,width,height,stride;public ushort planes,bitsPerPixel;public IntPtr bits; }
 [StructLayout(LayoutKind.Sequential)] struct BitmapHeader { public uint size;public int width,height;public ushort planes,bits;public uint compression,imageSize;public int xResolution,yResolution;public uint colors,important; }
 [StructLayout(LayoutKind.Sequential)] struct DibSection { public NativeBitmap bitmap;public BitmapHeader header;public uint mask1,mask2,mask3;public IntPtr section;public uint offset; }
 [DllImport("gdi32.dll")] static extern int GetObject(IntPtr bitmap,int size,out DibSection data);
 public static string Read(string path) {
  ImageFactory item=null;IntPtr bitmap=IntPtr.Zero;
  try {
   Guid iid=typeof(ImageFactory).GUID;
   if(SHCreateItemFromParsingName(path,IntPtr.Zero,ref iid,out item)<0 || item==null)return null;
   if(item.GetImage(new Size{cx=48,cy=48},4,out bitmap)<0 || bitmap==IntPtr.Zero)return null;
   DibSection dib;GetObject(bitmap,Marshal.SizeOf(typeof(DibSection)),out dib);var data=dib.bitmap;
   // FromHbitmap drops the alpha channel. Shell DIBs expose premultiplied BGRA pixels.
   using(var source=data.bits!=IntPtr.Zero && data.bitsPerPixel==32
     ? new Bitmap(data.width,data.height,data.stride,PixelFormat.Format32bppPArgb,data.bits)
     : Image.FromHbitmap(bitmap))
   using(var image=source.Clone(new Rectangle(0,0,source.Width,source.Height),PixelFormat.Format32bppArgb))
   using(var stream=new MemoryStream()){
    if(data.bits!=IntPtr.Zero && data.bitsPerPixel==32 && dib.header.height>0)image.RotateFlip(RotateFlipType.RotateNoneFlipY);
    image.Save(stream,ImageFormat.Png);return "data:image/png;base64,"+Convert.ToBase64String(stream.ToArray());
   }
  }catch(Exception){return null;}
  finally {if(bitmap!=IntPtr.Zero)DeleteObject(bitmap);if(item!=null)Marshal.ReleaseComObject(item);}
 }
}
'@;
$items=([Console]::In.ReadToEnd() | ConvertFrom-Json);
foreach($item in $items){
 $icon=$null;
 foreach($source in $item.sources){$icon=[JinavShellIcon]::Read([string]$source);if($icon){break}}
 if($icon){[Console]::Out.WriteLine((@{id=$item.id;icon=$icon} | ConvertTo-Json -Compress))}
}`;
export function windowsIconSources(entry: AppEntry): string[] {
  const sources: string[] = [];
  if (entry.id.startsWith("aumid:"))
    sources.push(`shell:AppsFolder\\${entry.id.slice(6)}`);
  else if (/\.lnk$/i.test(entry.id)) sources.push(entry.id);
  if (entry.path) sources.push(entry.path);
  return [...new Set(sources)];
}
export function windowsAppIcons(
  entries: readonly AppEntry[],
  signal?: AbortSignal,
): Promise<AppEntry[]> {
  if (!entries.length) return Promise.resolve([]);
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-STA",
        "-EncodedCommand",
        Buffer.from(shellIconScript, "utf16le").toString("base64"),
      ],
      { windowsHide: true, shell: false },
    );
    const icons = new Map<string, string>();
    const allowed = new Set(entries.map((e) => e.id));
    let buffer = "",
      bytes = 0,
      finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      if (signal?.aborted)
        reject(signal.reason ?? Error("Icon discovery cancelled"));
      else
        resolve(
          entries.map((entry) =>
            icons.has(entry.id)
              ? { ...entry, icon: icons.get(entry.id) }
              : entry,
          ),
        );
    };
    const cancel = () => {
      child.kill();
      finish();
    };
    const timer = setTimeout(cancel, 30000);
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) {
      cancel();
      return;
    }
    const result = z
      .object({
        id: z.string().max(2048),
        icon: z
          .string()
          .max(200000)
          .regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/),
      })
      .strict();
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      if (finished) return;
      bytes += Buffer.byteLength(chunk);
      buffer += chunk;
      if (bytes > 32 * 1024 * 1024 || buffer.length > 256000) {
        cancel();
        return;
      }
      let end;
      while ((end = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        try {
          const parsed = result.safeParse(JSON.parse(line));
          if (parsed.success && allowed.has(parsed.data.id))
            icons.set(parsed.data.id, parsed.data.icon);
        } catch {
          /* Diagnostics are not icons. */
        }
      }
    });
    child.stderr.resume();
    child.stdin.on("error", () => {
      child.kill();
      finish();
    });
    child.on("error", finish);
    child.on("close", finish);
    child.stdin.end(
      JSON.stringify(
        entries.map((entry) => ({
          id: entry.id,
          sources: windowsIconSources(entry),
        })),
      ),
    );
  });
}
