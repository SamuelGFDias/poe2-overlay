// Cria (ou atualiza) o atalho "PoE2 Overlay" no menu Iniciar do usuário.
// Uso: npm run shortcut
//      npm run autostart      -> também abre com o Windows, escondido, e aparece quando o PoE2 abrir
//      npm run autostart:off  -> remove só a inicialização com o Windows
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const electron = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const icon = path.join(root, 'assets', 'icon.ico');
if (!fs.existsSync(electron)) {
  console.error(`Electron não encontrado em ${electron}. Rode "npm install" na pasta do projeto.`);
  process.exit(1);
}

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'"; // string literal do PowerShell
const run = (ps) => process.stdout.write(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' }));

function shortcut(folder, args, description) {
  return [
    `$dir = [Environment]::GetFolderPath('${folder}')`,
    "$lnkPath = Join-Path $dir 'PoE2 Overlay.lnk'",
    '$lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($lnkPath)',
    `$lnk.TargetPath = ${q(electron)}`,
    `$lnk.Arguments = ${q(args)}`,
    `$lnk.WorkingDirectory = ${q(root)}`,
    `$lnk.IconLocation = ${q(icon + ',0')}`,
    `$lnk.Description = ${q(description)}`,
    '$lnk.Save()',
    'Write-Output "Atalho criado: $lnkPath"',
  ].join('; ');
}

const mode = process.argv[2] || '';
if (mode === '--autostart-off') {
  run("$p = Join-Path ([Environment]::GetFolderPath('Startup')) 'PoE2 Overlay.lnk'; if (Test-Path $p) { Remove-Item $p; 'Inicialização com o Windows removida.' } else { 'Não estava ativada.' }");
} else {
  run(shortcut('Programs', `"${root}"`, 'Assistente de build do Path of Exile 2 (chat com Claude)'));
  if (mode === '--autostart') {
    run(shortcut('Startup', `"${root}" --background`, 'PoE2 Overlay em segundo plano: aparece quando o Path of Exile 2 abre'));
  }
}
