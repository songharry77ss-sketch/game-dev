// Run node tools/media-review.mjs from Aether. Local, sequential, read-only inputs.
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkGrainEdition,grainFPS,grainFrames} from './grain-edition.mjs'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const dir='studio/media-review'
fs.mkdirSync(dir,{recursive:true})
// Keep dated human observations separate from automated results on repeat runs.
const priorNotes=fs.existsSync(dir+'/검수.md')?fs.readFileSync(dir+'/검수.md','utf8').match(/^## \d{4}년 .*?검토 메모[\s\S]*?(?=^## 화면 표본)/m)?.[0].trim():''
const run=(cmd,args)=>spawnSync(cmd,args,{encoding:'utf8',windowsHide:true,maxBuffer:12e6})
const probe=f=>JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',f]).stdout)
const files=['publish','publish02'].flatMap(folder=>fs.readdirSync(folder,{recursive:true}).filter(f=>f.endsWith('.mp4')).map(f=>folder+'/'+f.replaceAll('\\','/'))).sort((a,b)=>fs.statSync(a).size-fs.statSync(b).size)
const rows=[], detail=[],checks=[], views=[]
const sources={단비:'turns/rain-film/film',강변:'turns/river/film',퇴원:'turns/visit-cut/film',햇살:'turns/sun-cut/film',나래:'turns/narae-cut/film',첫날:'conversation',병문안:'visitor',약속:'promise',다솜:'childhood',은우:'paths',두세대:'generations',미르:'mir-reel',이안:'ian-reel','지유의 아빠':'quiz/film',하늘:'grain/motion/film'}
const grainSamples=[0,132,252,336,396,492,grainFrames-1]
const grainCaption='하늘의 밭은 표지, 시작, 파종(5.5초), 이별 기록(10.5초), 수확(14초), 서진의 말(16.5초), 수확 기록(20.5초), 마지막 화면 순서다.'
// Check one new edit without rewriting the full review of existing films.
const single=process.argv[2]==='--single'
const selected=single?files.filter(f=>path.basename(f,'.mp4')===process.argv[3]):files
if(single&&selected.length!==1)throw new Error('영상 이름을 확인하세요.')
const privateData=/(?:[A-Z]:[\\/]|file:\/\/|localhost\b|127\.0\.0\.1|[\w.-]+@[\w.-]+\.[a-z]{2,}|010[- ]\d{4}[- ]\d{4}|(?:token|api[_-]?key|password)\s*[:=]\s*["']?[a-z\d_-]{8})/i
const stamp=s=>s.split(/[:,]/).reduce((t,v,i)=>t*(i===3?1000:60)+Number(v),0)/1000
function extras(f,id,duration,meta){
  const recipe=id==='첫집'?'tools/shelter-journal':'studio/'+(sources[id]||'publish')
  const code=fs.readFileSync(recipe+'.mjs','utf8')
  const assets=['music','ambience','hearth','sfx'].filter(x=>code.includes(x+'.mp3')||code.includes("sound('"+x+"'"))
  const notes=[]
  if(privateData.test(JSON.stringify(meta)))notes.push('메타데이터에 공개 전 검토할 문자열')
  if(!assets.length||assets.some(x=>!fs.existsSync('public/'+x+'.mp3')))notes.push('음원 파일 확인')
  if(f.startsWith('publish/')||fs.existsSync(f.replace('.mp4','.srt'))){
    const txt=fs.readFileSync(f.replace('.mp4','.srt'),'utf8')
    const entries=[...txt.matchAll(/(\d\d:\d\d:\d\d,\d{3}) --> (\d\d:\d\d:\d\d,\d{3})/g)]
    let prev=0,broken=!entries.length
    for(const [,start,end] of entries){
      const a=stamp(start),b=stamp(end)
      if(a<prev||a>=b||b>duration+.05)broken=true
      prev=b
    }
    notes.push('SRT '+entries.length+'개 '+(broken?'시점 확인 필요':'시점 정상'))
  }
  detail.push('| '+[id,recipe+'.mjs',assets.join(', '),notes.join(' · ')||'별도 자막 없음'].join(' | ')+' |')
  if(notes.some(t=>!t.endsWith('시점 정상')))process.exitCode=1
}
function linkReview(){
  const refs=new Set(),missing=new Set()
  for(const folder of ['publish','publish02']){
    for(const file of fs.readdirSync(folder,{recursive:true}).filter(f=>f.endsWith('.html'))){
      const input=path.join(folder,file)
      // JS builds the remaining gallery links at run time. check-stories exercises those.
      const markup=fs.readFileSync(input,'utf8').replace(/<script\b[\s\S]*?<\/script>/gi,'')
      for(const [,url] of markup.matchAll(/\b(?:src|href|poster)=["']([^"'#?]+)/gi)){
        if(/^(?:data:|blob:)/.test(url))continue
        const dest=path.normalize(path.join(path.dirname(input),decodeURIComponent(url))).replaceAll('\\','/')
        if(!dest.startsWith(folder+'/'))refs.add(folder+' → '+dest)
        if(!/^(?:publish(?:02)?\/|에테르 섬\.html$)/.test(dest)||!fs.existsSync(dest))missing.add(input+' → '+url)
      }
    }
  }
  if(missing.size)process.exitCode=1
  return '개별 폴더만 배포할 때 확인할 상위 경로는 '+([...refs].join(', ')||'없음')+'. 전체 묶음의 정적 링크 누락은 '+([...missing].join(', ')||'없음')+'.'
}
function collateral(){
  const flagged=[]
  // Check that the question about the child's reply has a visible answer.
  const child=run('ffmpeg',['-hide_banner','-loglevel','error','-threads','2','-filter_threads','1','-y','-i','publish02/다솜.mp4','-vf',"select='eq(n,270)+eq(n,362)+eq(n,410)',scale=288:512,tile=3x1",'-frames:v','1','-update','1','-q:v','2',dir+'/걸음마.jpg'])
  if(!child.status)views.push('다솜의 답변 확인용 표본 (9초, 12초, 13.7초)\n\n![답변](걸음마.jpg)')
  for(const folder of ['publish','publish02']){
    const names=fs.readdirSync(folder,{recursive:true})
    for(const name of names){
      const input=path.join(folder,name)
      if(/\.(html|txt|srt)$/.test(name)){
        const txt=fs.readFileSync(input,'utf8')
        if(privateData.test(txt))flagged.push(input)

      }
      if(!/\.(jpg|png)$/i.test(name)||/cover\.jpg$/i.test(name))continue
      const id=path.parse(name).name,out=dir+'/still-'+id+'.jpg'
      const p=probe(input).streams[0]
      const result=run('ffmpeg',['-v','error','-nostdin','-y','-xerror','-threads','1','-filter_threads','1','-i',input,'-vf','scale=380:300:force_original_aspect_ratio=decrease','-q:v','2','-frames:v','1','-update','1',out])
      views.push(name+' ('+p.width+'×'+p.height+')\n\n'+(result.status===0?'!['+id+'](still-'+id+'.jpg)':'디코딩 확인 필요'))
    }
  }
  checks.push('텍스트의 로컬 경로, 전화번호, 이메일, 인증 정보 형식 탐지 결과는 '+(flagged.join(', ')||'0건')+'이다. 수동 검토를 보완하는 형식 검사다.')
  checks.push(linkReview())
}
function save(){
  if(single){
    const [id,duration,video,dimensions,audio,levels,cover,status]=rows[0]
    fs.writeFileSync(dir+'/검수-'+id+'.md',[
      '# '+id+' 영상 확인', '', '검사 결과 · '+status,
      [duration+'초',video,dimensions,audio,'평균과 피크 '+levels+' dBFS','표지 '+cover].join(' · '),
      '', '| 영상 | 스크립트 | 게임 음원 | 참고 |','|---|---|---|---|',...detail,
      '',id==='하늘'?grainCaption:'표지와 영상의 시작, 1초, 중간, 끝나기 1초 전, 마지막 화면입니다.', '',
      '!['+id+']('+id.replaceAll(' ','%20')+'.jpg)',''
    ].join('\n'))
    return
  }
  fs.writeFileSync(dir+'/검수.md',[
    '# 에테르 섬 공개 전 미디어 검수', '', '전체 '+files.length+'편 중 '+rows.length+'편 검사. 원본을 변경하지 않고 로컬에서 순차 디코딩했다.',
    '검수 이미지 순서는 표지, 첫 프레임, 1초, 중앙, 종료 1초 전, 마지막 프레임이다. 검은 화면이 0.7초 이상이거나 무음이 1초 이상이면 재확인을 표시한다.',
    grainCaption,
    '평균 음량과 피크는 dBFS 단위다. 음원 권리와 문구 사실성은 별도 확인이 필요하다.', '',
    '| 영상 | 초 | 영상 코덱 · 형식 | 크기 · 비율 · fps | 오디오 · Hz · 채널 | 평균 / 피크 | 표지 | 검수 |',
    '|---|---:|---|---|---|---|---|---|',...rows.map(r=>'| '+r.join(' | ')+' |'), '',
    '## 음원과 자막', '', '음원은 제작 스크립트에 기재된 public 폴더 MP3 후보 목록이다. 실제 음원의 식별 결과나 권리 증빙은 아니다. SRT 시점은 역순, 겹침, 길이 초과를 검사했다.', '',
    '| 영상 | 제작 스크립트 | 로컬 음원 후보 | 부가 점검 |','|---|---|---|---|',...detail,'',
    '## 게시 전 확인','',...checks.map(x=>'- '+x),
    '- 영상에 한글이 이미 표시되므로 SRT를 다시 화면에 입히지 않는다. 외부에 올릴 때 제작 메모와 brand.txt의 채널 설정안은 제외한다.',
    '- Shorts에서 벼락을 맞은 횟수는 첫 번째 타격까지 포함해 총 두 번이다. 건강 35는 피격 직후 수치다.',
    '- 은우의 직업은 두 회차의 결과다. 노래의 효과를 받은 다섯 명에는 은우도 포함된다. 다솜의 노래는 플레이어가 고른 행동이다.',
    '- 다솜이 외출하는 장면은 수정 전 기록이다. 두세대 마지막 연구는 따로 시작한 마을이다. 영상에서 이 구분을 유지한다.',
    '- 이안의 두 마을은 같은 기도에 각각 한 번씩 응답한 플레이 기록이다. 가족 관계를 정해진 보상처럼 소개하지 않는다. 시련으로 얻는 신앙은 35이며 소원을 들어줄 때보다 25 많다.',
    ...(priorNotes?['',priorNotes]:[]),'','## 화면 표본','',...rows.map(r=>'### '+r[0]+'\n\n![검수]('+r[0].replaceAll(' ','%20')+'.jpg)\n'),
    '## 프로필과 추가 이미지','', ...views.map(x=>x+'\n')
  ].join('\n'))
}
if(process.argv[2]==='--links'){
  const report=dir+'/검수.md',text=fs.readFileSync(report,'utf8')
  const note=linkReview()
  if(!/^- 개별 폴더만 배포할 때 .+$/m.test(text))throw Error('전체 검수표를 먼저 생성하세요.')
  fs.writeFileSync(report,text.replace(/^- 개별 폴더만 배포할 때 .+$/m,()=>'- '+note))
  console.log(note)
}else{
for(const f of selected){
  const id=path.basename(f,'.mp4'), c=f.startsWith('publish02/')?f.replace('.mp4','-cover.jpg'):path.dirname(f)+'/cover.jpg'
  try{
    const {streams,format}=probe(f),v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio'),p=probe(c).streams[0]
    const grain=id==='하늘'
    if(grain)checkGrainEdition(f,v)
    extras(f,id,+format.duration,[format.tags,v.tags,a?.tags,p.tags])
    const rate=v.avg_frame_rate.split('/'),fps=rate[0]/rate[1],n=+v.nb_frames||Math.round(+format.duration*fps),k=Math.round(fps)
    const vertical=v.width<v.height,dim=vertical?'216:384':'336:189',out=dir+'/'+id+'.jpg'
    const samples=grain?grainSamples:[0,k,Math.floor(n/2),n-1-k,n-1]
    const sel=samples.map(z=>'eq(n,'+z+')').join('+')
    const g="[0:v]"+(grain?'showinfo=checksum=0,':'')+"blackdetect=d=0.7:pix_th=0.03,select='"+sel+"',scale="+dim+",setsar=1,tile="+samples.length+"x1[t];[1:v]scale="+dim+",setsar=1[c];[c][t]hstack=inputs=2:shortest=1[grid]"
    const result=run('ffmpeg',['-hide_banner','-nostats','-nostdin','-y','-xerror','-filter_complex_threads','2','-threads','2','-err_detect','explode','-i',f,'-threads','1','-i',c,'-filter_complex',g,'-map','[grid]','-q:v','2','-frames:v','1','-threads','1','-update','1',out,'-map','0:a:0','-af','silencedetect=n=-50dB:d=1,volumedetect','-f','null','-'])
    const l=result.stderr,mean=l.match(/mean_volume: ([\d.-]+)/)?.[1],max=l.match(/max_volume: ([\d.-]+)/)?.[1],issues=[]
    const decoded=grain?[...l.matchAll(/\[Parsed_showinfo_[^\]]+\]\s+n:\s*(\d+)\b/g)].length:0
    if(grain&&decoded!==grainFrames)issues.push('디코딩한 프레임 수')
    if(a?.channels!==2||+a.sample_rate!==48000||Math.abs(fps-(grain?grainFPS:30))>.05)issues.push('오디오 채널 또는 주사율')
    if(result.status!==0||!fs.existsSync(out)){issues.push('디코딩 확인');console.log(l.slice(-520))}
    if(v.width*p.height!==p.width*v.height)issues.push('표지 비율')
    if(grain&&(p.width!==1080||p.height!==1920))issues.push('표지 해상도')
    if(![9/16,16/9].includes(v.width/v.height)||v.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||a?.codec_name!=='aac')issues.push('포맷')
    if(!max||+max>=0||+mean<-32)issues.push('음량')
    if(Math.abs(+a?.duration-+v.duration)>.15)issues.push('A/V 길이 차이')
    for(const z of l.matchAll(/(black|silence)_start: *([\d.-]+)/g))issues.push(z[1]+' '+z[2]+'s')
    rows.push([id,(+format.duration).toFixed(2),v.codec_name+' '+v.pix_fmt,v.width+'×'+v.height+' '+(v.display_aspect_ratio||(vertical?'9:16':'16:9'))+' '+fps.toFixed(2)+(grain?' fps · '+decoded+'프레임':''),a?.codec_name+' '+a?.sample_rate+' '+a?.channels,mean+' / '+max,p.width+'×'+p.height,issues.join(', ')||'통과'])
  }catch(e){rows.push([id,'','','','','','','검사 오류']);console.log(e.message)}
  if(rows.at(-1).at(-1)!=='통과')process.exitCode=1
  save(); console.log(rows.at(-1).join(' '))
}
if(!single){collateral();save()}
}

