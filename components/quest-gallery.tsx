'use client';

import Image from 'next/image';
import { useState, type ReactNode } from 'react';
import { PlayIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/icon';
import s from './quest-game.module.css';

type Props = {
  folder: string;
  poster: string;
  trailerLabel: string;
  caption: ReactNode;
  screenshots: [file: string, label: string, alt: string][];
};

export function QuestGallery({ folder, poster, trailerLabel, caption, screenshots }: Props) {
  const [selected, setSelected] = useState(0);
  const scene = screenshots[selected - 1];
  const thumbnails = [['cover', 'Trailer'], ...screenshots];

  return (
    <section aria-label="Game trailer and screenshots" className={s.media}>
      <div className={s.screen}>
        {scene ? (
          <Image key={scene[0]} src={`/${folder}/${scene[0]}.webp`} alt={scene[2]}
            width={1600} height={900} sizes="(max-width: 1000px) 100vw, 865px" priority />
        ) : (
          <video aria-label={trailerLabel} controls playsInline preload="none"
            poster={`/${folder}/${poster}.webp`} src={`/${folder}/trailer.mp4`} />
        )}
      </div>
      <div className={s.strip}>
        {thumbnails.map(([file, label], index) => (
          <button type="button" key={label} aria-pressed={selected === index} onClick={() => setSelected(index)}>
            <Image src={`/${folder}/${file}.webp`} width={360} height={203} sizes="120px" alt="" />
            <span>{index === 0 && <Icon icon={PlayIcon} size={14} />}{label}</span>
          </button>
        ))}
      </div>
      <div className={s.caption} aria-live="polite">
        {scene ? `${scene[1]} · ${scene[2]}` : caption}
      </div>
    </section>
  );
}
