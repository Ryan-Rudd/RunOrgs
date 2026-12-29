// Inbox information is derived from completed attempts. Closing an update
// never edits the job, a decision or the historical entry.
export function updates(org){
  const dismissed=new Set(org.events.filter(e=>e.type==='update.dismissed').map(e=>e.objectId))
  const jobs=new Map(org.jobs.map(j=>[j.id,j]))
  return org.events.filter(e=>e.type==='job.completed'&&e.id&&!dismissed.has(e.id)&&jobs.get(e.objectId)?.status==='completed')
}
