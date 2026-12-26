import { QuestGallery } from '@/components/quest-gallery';

export default function Gallery() {
  return (
    <QuestGallery
      folder="apezone"
      poster="vault"
      trailerLabel="ApeZone trailer with instrumental soundtrack"
      caption={<>36 seconds · Game footage captured in Unity. Music from <a href="https://audionautix.com/free-music/house">Latin House Bed by Jason Shaw</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), trimmed and faded.</>}
      screenshots={[
        ['vault', 'Portal Hall', 'The illuminated tunnel leading into Portal Hall'],
        ['flume', 'Tidefall', 'The view from inside a flume at Tidefall'],
        ['ocean', 'Deep dive', 'A whale passes the wreck below the high dive'],
        ['spirit', 'Lost Forest', 'A forest spirit among the trees'],
        ['mimic', 'The Mimic', 'The Mimic in the darkness'],
      ]}
    />
  );
}
