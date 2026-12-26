import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import { QuestGallery } from '@/components/quest-gallery';
import { StudioLink } from '@/components/studio/link';
import { pocketRacers } from '@/data/games';
import s from '@/components/quest-game.module.css';

export const metadata = {
  title: 'Pocket Racers · Pixel Durham | Mark Whitley',
  description: pocketRacers.description,
  openGraph: { images: ['/pocket-racers/cover.webp'] },
};

export default function PocketRacersPage() {
  return (
    <article className={s.page}>
      <Link className={s.back} href="/?view=games"><Icon icon={ArrowLeft01Icon} size={17} /> Games</Link>
      <picture>
        <source media="(max-width:640px)" srcSet="/pocket-racers/cover.webp" />
        <Image className={s.hero} priority width={2200} height={660}
          src="/pocket-racers/hero.webp" alt="The blue number 5 rally car races past a golden sunset." />
      </picture>
      <div className={s.intro}>
        <div>
          <h1>Pocket Racers <span>In development</span></h1>
          <p>{pocketRacers.description}</p>
        </div>
        <div className={s.buy}>
          <button type="button" disabled>Coming soon to Meta</button>
          <small>Quest 3 &amp; 3S · Single-player</small>
        </div>
      </div>
      <QuestGallery
        folder="pocket-racers"
        poster="poster"
        trailerLabel="Pocket Racers trailer with music, engine sounds and cheering"
        caption={<>30 seconds · Gameplay captured in Unity. Music by MintoDog, <a href="https://opengameart.org/content/heavy-battle-1">Heavy Battle 1</a>.</>}
        screenshots={[
          ['sweden', 'Sweden', 'A white rally car powers through the snow with its spotlights on.'],
          ['tabletop', 'Tabletop', 'A full miniature stage winds between the red rocks of Utah.'],
          ['scotland', 'Scotland', 'The blue Apex lights up a wet Scottish bend at night.'],
          ['hq', 'Team HQ', 'An electric rally car on the turntable beneath the trophy balcony.'],
          ['japan', 'Japan', 'A rally car threads through pink cherry blossoms in Japan.'],
        ]}
      />
      <div className={s.notes}>
        <section>
          <h2>Your first drive</h2>
          <p>Use your Touch controllers to fit the course to your table. Practise in Finland, then race through all 18 gates to set your first time.</p>
        </section>
        <section>
          <h2>Race the world</h2>
          <p>Chase your fastest ghost, take on the daily challenge or enter the seven-stage World Championship. Your trophies are on display upstairs at Team HQ.</p>
        </section>
        <section>
          <h2>Unlock Gold Studio</h2>
          <p>Earn all 24 Intermediate golds to open the basement at HQ. Respray your car, draw a track and add jumps before taking it for a spin.</p>
        </section>
      </div>
      <div className={s.links}>
        <a href="/pocket-racers/privacy.html">Privacy</a>
        <StudioLink game="pocket-racers-vr" />
      </div>
    </article>
  );
}
