import Link from 'next/link';
import Image from 'next/image';
import {ArrowUpRight01Icon, ArrowLeft01Icon} from '@hugeicons/core-free-icons';
import {Icon} from '@/components/icon';
import {StudioLink} from '@/components/studio/link';
import Gallery from './gallery';
import s from '@/components/quest-game.module.css';

export const metadata = {
  title:'ApeZone · Pixel Durham | Mark Whitley',
  description:'Explore a jungle by hand, ride the flumes at Tidefall and become the monster. A free Early Access VR game on Quest 3 and 3S.',
  openGraph:{images:['/apezone/cover.webp']}
};
export default function ApeZone(){
  return <article className={s.page}>
    <Link className={s.back} href="/?view=games"><Icon icon={ArrowLeft01Icon} size={17}/> Games</Link>
    <picture>
      <source media="(max-width:640px)" srcSet="/apezone/cover.webp"/>
      <Image className={s.hero} priority width={2200} height={660} src="/apezone/hero.webp" alt="An ape swings past a waterfall as the Stalker watches from the canopy."/>
    </picture>
    <div className={s.intro}>
      <div><h1>ApeZone <span>Early Access</span></h1>
      <p>Push off with your hands and swing through the trees. Meet friends at the fountain, race down a flume or vote to see who gets to be the monster.</p></div>
      <div className={s.buy}><a href="https://www.meta.com/experiences/apezone/1455541084317633/" target="_blank" rel="noopener noreferrer">Get free on Meta Quest <Icon icon={ArrowUpRight01Icon} size={18}/></a><small>Quest 3 &amp; 3S · PEGI 16</small></div>
    </div>
    <Gallery/>
    <div className={s.notes}>
      <section><h2>Inside Portal Hall</h2><p>Head left of the fountain to vote for a chase game. The vote runs for 12 seconds. Only voters join the round, and AI apes fill the group up to five. In Solo, tap a game to practise straight away.</p></section>
      <section><h2>Playing together</h2><p>Choose Solo to explore alone, Private to share a room code or Public to meet other eligible players, including strangers. Update both headsets to the same version. Use your watch to leave a room.</p></section>
      <section><h2>Before you play</h2><p>Expect horror, flashing lights, simulated injuries, heights and fast motion. Switch off jump scares in settings or try fixed direction on the slides. Stop if you feel uncomfortable.</p></section>
    </div>
    <div className={s.links}><a href="/apezone/game.html">Help &amp; safety</a><a href="/apezone/privacy.html">Privacy</a><StudioLink game="apezone"/></div>
  </article>
}
