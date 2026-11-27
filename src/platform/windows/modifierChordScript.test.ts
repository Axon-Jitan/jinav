// Executes the production C# recognizer with deterministic key metadata, without desktop input.
import { expect, it } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { desktopEventScript } from "./desktopEvents";
import { modifierChordScript } from "./modifierChordScript";
it.skipIf(process.platform !== "win32")(
  "recognizes all key/release orders once, suppressing mixed shortcuts, repeats, and clicks",
  async () => {
    const orders = [
      [0xa0, 0xa2, 0xa4],
      [0xa0, 0xa4, 0xa2],
      [0xa2, 0xa0, 0xa4],
      [0xa2, 0xa4, 0xa0],
      [0xa4, 0xa0, 0xa2],
      [0xa4, 0xa2, 0xa0],
    ];
    const calls: string[] = [];
    calls.push(
      `[int[][]]$orders=@(${orders.map((order) => `@(${order.join(",")})`).join(",")}); foreach($down in $orders){foreach($up in $orders){[JinavModifierChord]::Reset();$n=0;foreach($k in $down){if([JinavModifierChord]::Update($k,$true)){throw 'Fired before release'}};foreach($k in $up){if([JinavModifierChord]::Update($k,$false)){$n++}};if($n -ne 1){throw 'Expected one release trigger'}}}`,
    );
    const bad = [
      "[JinavModifierChord]::Update(65,$true)",
      "[JinavModifierChord]::Update(91,$true)",
      "[JinavModifierChord]::Cancel()",
    ];
    for (const extra of bad)
      calls.push(
        `[JinavModifierChord]::Reset(); [void][JinavModifierChord]::Update(160,$true);[void][JinavModifierChord]::Update(162,$true);[void][JinavModifierChord]::Update(164,$true);[void](${extra}); foreach($k in @(160,162,164)){if([JinavModifierChord]::Update($k,$false)){throw 'Unexpected trigger for mixed input'}}`,
      );
    calls.push(
      "[JinavModifierChord]::Reset();[void][JinavModifierChord]::Update(65,$true);foreach($k in @(161,163,165)){[void][JinavModifierChord]::Update($k,$true)};foreach($k in @(161,163,165)){if([JinavModifierChord]::Update($k,$false)){throw 'Triggered with other key held'}}",
    );
    calls.push(
      "[JinavModifierChord]::Reset();foreach($k in @(161,163,165,165,165)){if([JinavModifierChord]::Update($k,$true)){throw 'Repeat triggered'}};$n=0;foreach($k in @(165,161,163)){if([JinavModifierChord]::Update($k,$false)){$n++}};if($n -ne 1){throw 'Right-side keys failed'}",
    );
    calls.push(
      "[JinavModifierChord]::Reset();foreach($k in @(160,162)){[void][JinavModifierChord]::Update($k,$true)};if([JinavModifierChord]::Active){throw 'Early hold'};[void][JinavModifierChord]::Update(164,$true);if(-not [JinavModifierChord]::Active){throw 'Hold not active'};[void][JinavModifierChord]::Update(160,$false);if([JinavModifierChord]::Active){throw 'Hold survived release'}",
    );
    const script = `$ErrorActionPreference='Stop'; Add-Type -TypeDefinition @'\n${modifierChordScript}\n'@\n${calls.join("\n")}\nWrite-Output 'passed'`;
    const { stdout } = await promisify(execFile)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { windowsHide: true, timeout: 20000, maxBuffer: 65536 },
    );
    expect(stdout.trim()).toBe("passed");
  },
  25000,
);

it.skipIf(process.platform !== "win32")(
  "compiles the native event helper without installing hooks or sending input",
  async () => {
    const script = desktopEventScript.replace(
      "[JinavEvents]::Run();",
      "Write-Output 'compiled'",
    );
    const { stdout } = await promisify(execFile)(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        Buffer.from(script, "utf16le").toString("base64"),
      ],
      { windowsHide: true, timeout: 20000, maxBuffer: 65536 },
    );
    expect(stdout.trim()).toBe("compiled");
  },
  25000,
);
