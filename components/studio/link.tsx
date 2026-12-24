import Link from 'next/link';
import {Icon} from '@/components/icon';
import {LockIcon} from '@hugeicons/core-free-icons';
export function StudioLink({game}:{game:string}){
  return <Link prefetch={false} style={{display:'inline-flex',alignItems:'center',gap:8,minHeight:44,fontSize:13,color:'var(--secondary)'}} href={'/playground/'+game+'/analytics'}><Icon icon={LockIcon} size={15}/> Studio analytics</Link>
}
