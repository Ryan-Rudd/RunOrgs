import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
const hash=(pass,salt)=>derive(pass,salt,32,{N:65536,maxmem:128*1024*1024})

// An unattended window lock, additional to the device’s own login and key store.
// Background workers keep their in-memory service until the app quits.
export class Session {
  constructor(store){
    this.store=store
    this.enabled=!!store.preference('lock')
    this.locked=this.enabled
    this.busy=false
    this.epoch=0
    this.attempts=0
    this.next=0
  }
  lock(){
    if(!this.enabled)throw Error('Set a lock passphrase in Settings first.')
    this.locked=true
    this.epoch++
  }
  async change(name,data){
    if(this.busy||Date.now()<this.next)throw Error('Wait a moment before trying again.')
    const epoch=this.epoch
    this.busy=true
    try{
      const record=this.store.preference('lock')
      const pass=data.passphrase
      if(typeof pass!=='string'||pass.length>256)throw Error('Enter a valid passphrase.')
      if(name==='device.enable'&&!record){
        if(pass.trim().length<12||data.confirm!==pass)throw Error('Use a matching passphrase of 12 to 256 characters.')
        const salt=randomBytes(16).toString('base64')
        this.store.savePreference('lock',{salt,proof:(await hash(pass,salt)).toString('base64')})
        this.enabled=true
      }else if(record&&(name==='device.unlock'||(name==='device.disable'&&!this.locked))){
        const actual=await hash(pass,record.salt)
        if(epoch!==this.epoch)throw Error('The session changed. Try again.')
        if(!timingSafeEqual(actual,Buffer.from(record.proof,'base64'))){
          this.next=Date.now()+Math.min(30000,500*2**this.attempts++)
          throw Error('Incorrect passphrase. Try again.')
        }
        this.attempts=0
        this.locked=false
        if(name==='device.disable'){
          this.store.savePreference('lock',null)
          this.enabled=false
        }
      }else throw Error('Reopen lock settings.')
    }finally{this.busy=false}
  }
}
