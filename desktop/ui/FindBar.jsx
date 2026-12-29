import React, {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {ChevronDown, ChevronUp, Search, X} from 'lucide-react'
import './FindBar.css'

// Remount on company and route changes to discard the query and all highlights.
export function FindBar() {
  const [visible, setVisible] = useState(false)
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const input = useRef(null)
  const previousFocus = useRef(null)
  const timer = useRef()
  const last = useRef(null)
  const revision = useRef(0)
  const command = useRef()
  const restore = useRef()
  const bridge = window.runorgs

  function clear() {
    clearTimeout(timer.current)
    revision.current++
    last.current = null
    restore.current = null
    bridge.findInView('clear').catch(() => {})
  }

  async function search(value, action = 'start') {
    clearTimeout(timer.current)
    if (!value.trim()) {
      clear()
      setStatus('')
      return
    }
    const request = ++revision.current
    const before = last.current
    if (!before) action = 'start'
    // Chromium otherwise finds the query in its own field and counts the
    // status label. Keep the search bar out of the native match set.
    const bar = input.current?.closest('.view-find')
    if (!bar) return
    if (bar.contains(document.activeElement)) restore.current = document.activeElement
    bar.inert = true
    const result = await bridge.findInView(action,value)
      .catch(() => ({error:'Find unavailable. Try again.'}))
    if (revision.current === request) {
      bar.inert = false
      restore.current?.focus({preventScroll:true})
      restore.current = null
    }
    if (revision.current !== request || result.cancelled) return
    if (result.error) {
      setStatus(result.error)
      last.current = null
      return
    }
    last.current = result
    const {current,matches} = result
    const wrapped = before && matches > 0 && before.matches === matches &&
      ((action === 'next' && before.current === matches && current === 1) ||
       (action === 'previous' && before.current === 1 && current === matches))
    setStatus(matches ? current+' of '+matches+(wrapped ? ' · Wrapped' : '') : 'No matches')
  }

  function change(value,composing = false) {
    clearTimeout(timer.current)
    revision.current++
    last.current = null
    setText(value)
    if (!value.trim()) return search('')
    if (composing) return setStatus('')
    setStatus('Finding…')
    timer.current = setTimeout(() => search(value),110)
  }

  function close() {
    if (!visible) return
    clear()
    setText('')
    setStatus('')
    setVisible(false)
    const prior = previousFocus.current
    const target = prior?.isConnected && !prior.disabled && prior !== document.body ? prior : document.getElementById('content')
    target?.focus({preventScroll:true})
    previousFocus.current = null
  }

  command.current = action => {
    if (action === 'clear') return close()
    if (document.querySelector('dialog[open]')) return
    if (!visible) {
      previousFocus.current = document.activeElement
      setVisible(true)
    } else if (action === 'open' || !text.trim()) {
      input.current?.focus()
      input.current?.select()
    } else search(text,action)
  }

  useLayoutEffect(() => {
    if (visible) input.current?.focus()
  },[visible])

  useEffect(() => {
    const unsubscribe = bridge.onFind(action => command.current(action))
    return () => {
      unsubscribe()
      clear()
    }
  },[])

  useEffect(() => {
    if (!visible) return
    const onKey = event => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
          document.querySelector('dialog[open]')) return
      event.preventDefault()
      command.current('clear')
    }
    window.addEventListener('keydown',onKey)
    return () => window.removeEventListener('keydown',onKey)
  },[visible])

  return <div className="find-slot">
    {visible && <div className="view-find" role="search" aria-label="Find in view">
      <label>
        <Search aria-hidden size={15}/>
        <input ref={input} aria-label="Find in view" placeholder="Find in view" value={text}
          maxLength={240} autoComplete="off" spellCheck={false}
          onCompositionStart={() => clearTimeout(timer.current)}
          onCompositionEnd={event => change(event.currentTarget.value)}
          onChange={event => change(event.target.value,event.nativeEvent.isComposing)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Enter') {
              event.preventDefault()
              search(text,event.shiftKey ? 'previous' : 'next')
            }
          }}/>
      </label>
      <span role="status" aria-live="polite" aria-atomic="true">{status}</span>
      <div className="view-find-controls">
        <button className="ghost icon" aria-label="Find previous" title="Find previous (Shift+Enter)"
          disabled={!text.trim()} onClick={() => search(text,'previous')}><ChevronUp size={17}/></button>
        <button className="ghost icon" aria-label="Find next" title="Find next (Enter)"
          disabled={!text.trim()} onClick={() => search(text,'next')}><ChevronDown size={17}/></button>
        <button className="ghost icon" aria-label="Clear find" title="Clear find (Esc)"
          onClick={close}><X size={16}/></button>
      </div>
    </div>}
  </div>
}
