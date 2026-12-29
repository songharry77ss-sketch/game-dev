// Run from a fresh checkout with Node.js 24. All outputs are local.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { existsSync } from 'node:fs'

const root = fileURLToPath(new URL('.', import.meta.url))
const windows = process.platform === 'win32'
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('Node.js 24 이상을 설치해 주세요. 현재 버전은 ' + process.version + '입니다.')
  process.exit(1)
}
function execute(cwd, cmd, args) {
  const p = spawnSync(cmd, args, {cwd, stdio:'inherit'})
  if (p.error) throw p.error
  if (p.status !== 0) throw new Error(cmd + ' ' + args.join(' ') + ' 실행 실패')
}
function npm(cwd, ...args) {
  if (windows) execute(cwd, 'cmd.exe', ['/d','/c','npm.cmd', ...args])
  else execute(cwd, 'npm', args)
}
const projects = [
  ['강남 시티', '.', 'portable', '강남 드라이브.html'],
  ['에테르 섬', 'Aether', 'build', '에테르 섬.html'],
  ['이타카', 'Ithaca', 'build', 'Troy-3D.html'],
  ['MIRA', 'Glassroom', null, 'MIRA.html']
]
const failed = []
for (const [name, path, script, html] of projects) {
  const cwd = resolve(root, path)
  console.log('\n▶ ' + name)
  try {
    if (script) {
      npm(cwd,'ci','--prefer-offline','--no-audit','--no-fund')
      npm(cwd,'run',script)
    } else {
      execute(cwd,process.execPath,['tools/build.mjs'])
    }
    if (path === 'Ithaca') execute(cwd,process.execPath,['Preview/pack.mjs'])
    if (!existsSync(resolve(cwd,html))) throw new Error(html + '을 만들지 못했습니다.')
  } catch (error) {
    failed.push(name)
    console.error(error.message)
  }
}
if (failed.length) {
  console.error('\n실패한 게임 — ' + failed.join(', ') + '\n위 오류, 인터넷 연결, Node.js와 npm 설치 상태를 확인하고 다시 실행하세요.')
  process.exitCode = 1
} else {
  console.log('\n네 게임의 웹 빌드가 준비됐습니다. Codex에서 다음 폴더를 열어 주세요.\n' + root)
  console.log('Unity, 미라 데스크톱, 에테르 로컬 AI는 새 PC에서 이어하기.md를 참고하세요.')
}
