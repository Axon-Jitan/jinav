// Recognizes the modifier-only chord inside the native hook; emits no individual keys.
export const modifierChordScript = `
public static class JinavModifierChord {
 static System.Collections.Generic.HashSet<int> modifiers=new System.Collections.Generic.HashSet<int>();
 static System.Collections.Generic.HashSet<int> others=new System.Collections.Generic.HashSet<int>();
 static bool armed=false,blocked=false;
 public static void Reset(){modifiers.Clear();others.Clear();armed=false;blocked=false;}
 static int Kind(int key) {
  if(key==0x11 || key==0xA2 || key==0xA3)return 1;
  if(key==0x12 || key==0xA4 || key==0xA5)return 2;
  if(key==0x10 || key==0xA0 || key==0xA1)return 4;
  if(key==0x5B || key==0x5C)return 8;
  return 0;
 }
 public static bool Active { get {int mask=0;foreach(int held in modifiers)mask|=Kind(held);return armed && !blocked && mask==7 && others.Count==0;} }
 public static void Cancel(){if(modifiers.Count>0)blocked=true;}
 public static bool Update(int key,bool down) {
  int kind=Kind(key);
  if(kind==0){if(down){others.Add(key);Cancel();}else others.Remove(key);return false;}
  if(down)modifiers.Add(key);else modifiers.Remove(key);
  int mask=0;foreach(int held in modifiers)mask|=Kind(held);
  if(others.Count>0 || (mask&8)!=0)blocked=true;
  if(down && mask==7 && !blocked)armed=true;
  if(mask!=0)return false;
  bool fire=armed && !blocked && others.Count==0;
  armed=false;blocked=false;
  return fire;
 }
}`;
