// Old journals store one dialogue cursor per person. Keep that shape until
// the first completed walk. A walk never advances the dialogue cursor.
const key='gangnam:encounters:v1'

function browserStorage(){
  // Accessing localStorage itself can throw on restricted origins.
  try { return globalThis.window?.localStorage } catch { return null }
}

export function makeEncounterProgress(roles,storage=browserStorage()){
  const met=new Set(),pending=new Set()
  const walked=new Set(),pendingWalks=new Set()
  let bookmarks=Object.create(null),saved=false
  let hadDocument=false,discarded=null

  // Read immediately before writing as well as on demand. Other tabs can
  // change the document between any two conversations, even before the
  // browser delivers a storage event. Only unsaved local edits carry over.
  function pull(){
    saved=false
    if(!storage)return false
    let raw
    try { raw=storage.getItem(key) }
    catch { return false } // Never write over a document we couldn't read.
    if(raw===null){
      // A deletion after seeing a document is an explicit reset. Repeated
      // reads of an empty store during a quota failure aren't resets.
      if(hadDocument){pending.clear();pendingWalks.clear()}
      discarded=null
    }
    hadDocument=raw!==null

    // Retain the last usable local state if the document was damaged.
    // An actual interaction can replace it, but a refresh never writes.
    let data
    try { data=raw===null?{}:JSON.parse(raw) }
    catch { return true }
    if(!data||typeof data!=='object'||Array.isArray(data))return true
    const next=Object.create(null)
    saved=!discarded&&pending.size===0&&pendingWalks.size===0
    for(const {id,lines} of roles){
      if(pending.has(id))next[id]=bookmarks[id]
      else if(Object.hasOwn(data,id)){
        const index=data[id]
        if(!Number.isInteger(index)||index<0||index>=lines.length)saved=false
        else if(discarded?.[id]!==index)next[id]=index
      }
    }
    bookmarks=next
    met.clear()
    walked.clear()
    for(const {id,name} of roles)if(Object.hasOwn(next,id))met.add(name)
    const walks=Array.isArray(data._walks)?data._walks:[]
    if(data._walks!==undefined&&walks!==data._walks)saved=false
    for(const {id} of roles){
      if(!Object.hasOwn(next,id)){pendingWalks.delete(id);continue}
      if(pendingWalks.has(id)||(!discarded&&walks.includes(id)))walked.add(id)
    }
    return true
  }
  function refresh(){
    const before=bookmarks,wasSaved=saved,prior=new Set(walked)
    pull()
    return wasSaved!==saved||roles.some(({id})=>before[id]!==bookmarks[id]||prior.has(id)!==walked.has(id))
  }
  function lastLine({id,lines}){
    return lines[bookmarks[id]]??null
  }
  function write(readable){
    if(readable){
      try {
        const doc=walked.size?{...bookmarks,_walks:[...walked]}:bookmarks
        storage.setItem(key,JSON.stringify(doc))
        pending.clear()
        pendingWalks.clear()
        hadDocument=true
        discarded=null
        saved=true
      } catch { saved=false }
    }
  }
  function completeWalk({id}){
    const readable=pull()
    if(!Object.hasOwn(bookmarks,id))return false
    if(!walked.has(id)||pendingWalks.has(id)){
      walked.add(id)
      pendingWalks.add(id)
      write(readable)
    }
    return true
  }
  function advance({id,name,lines}){
    const readable=pull()
    const next=((bookmarks[id]??-1)+1)%lines.length
    bookmarks[id]=next
    met.add(name)
    pending.add(id)
    write(readable)
    return next
  }
  function reset(){
    pending.clear()
    pendingWalks.clear()
    discarded=null
    saved=false
    if(storage){
      try {
        storage.removeItem(key)
        hadDocument=false
        saved=true
      } catch {
        // Hide the records we tried to remove, not conversations another
        // tab adds later. The next successful write completes this reset.
        pull()
        discarded=bookmarks
        saved=false
      }
    }
    bookmarks=Object.create(null)
    met.clear()
    walked.clear()
    return saved
  }
  pull()
  return {met,walked,completeWalk,lastLine,advance,reset,refresh,get saved(){return saved}}
}
