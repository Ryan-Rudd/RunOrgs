// Only request IDs survive outside this stream. Never write keyboard events,
// page bodies, screen images or raw process diagnostics to a log.
const failure = 'The Linux session ended. Check the computer before trying again.'
export function bridge(child, disconnect) {
  let closed = false, serial = 0, buffer = ''
  const waiting = new Map()
  function close() {
    if (closed) return
    closed = true
    for (const request of waiting.values()) {
      clearTimeout(request.timer)
      request.reject(Error(failure))
    }
    waiting.clear()
    buffer = ''
    child.stdin.end()
    disconnect()
  }
  child.once('error',close)
  child.once('close',close)
  child.stdin.once('error',close)
  child.stdout.once('error',close)
  child.stderr?.resume()
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', chunk=>{
    if (closed) return
    buffer += chunk
    if (buffer.length > 5 * 1024 * 1024) return close()
    let end
    while ((end=buffer.indexOf('\n'))>=0) {
      let result
      try { result=JSON.parse(buffer.slice(0,end)) } catch { return close() }
      buffer=buffer.slice(end+1)
      const request=waiting.get(result?.id)
      if (!request) return close()
      waiting.delete(result.id)
      clearTimeout(request.timer)
      if (result.ok===true) request.resolve(result.value)
      else request.reject(Error(request.message))
    }
  })
  function send(op,data={},timeout=15000) {
    if (closed || !child.stdin.writable || waiting.size>=24) return Promise.reject(Error(failure))
    const id=++serial
    const line=JSON.stringify({...data,id,op})+'\n'
    if (Buffer.byteLength(line)>512*1024) return Promise.reject(Error('Shorten this input.'))
    return new Promise((resolve,reject)=>{
      // Do not retry on timeout. A key or document save might have succeeded.
      const timer=setTimeout(close,timeout).unref()
      const message = ['read','browse','show'].includes(op) ?
        'Firefox could not open this page. Check the site and public web access.' :
        'Linux could not finish this step. Check the display before trying again.'
      waiting.set(id,{resolve,reject,timer,message})
      child.stdin.write(line)
    })
  }
  return {send,close}
}
