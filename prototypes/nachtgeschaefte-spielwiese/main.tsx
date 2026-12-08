import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { NightJobs } from '@/app/spielbereich/modules/nachtgeschaefte/night-jobs';
import { Scenery } from '@/app/spielbereich/modules/nachtgeschaefte/scenery';
import { SCENERIES, questLook } from '@/domain/quests/presentation';
import { QUESTS } from '@/domain/quests/index';

/** ?view=kulissen zeigt alle gezeichneten Kulissen, sonst das Brett mit echten Aufträgen. */
function Kulissen() {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(420px,1fr))', gap: 16 }}>
    {SCENERIES.map(id => { const q = QUESTS.find(x => questLook(x).scenery === id); const look = q ? questLook(q) : { ...questLook({ id, kind: '', place: '' }), scenery: id };
      return <figure key={id} style={{ margin: 0 }}><div style={{ position: 'relative', aspectRatio: '16/9', borderRadius: 12, overflow: 'hidden' }}><Scenery look={look} image={null} /></div><figcaption>{id} · {q?.title ?? '—'}</figcaption></figure>; })}
  </div>;
}
function App() {
  const [char, setChar] = useState<string | null>('demo-figur');
  return new URLSearchParams(location.search).get('view') === 'kulissen' ? <Kulissen /> : <NightJobs activeCharacterId={char} onActiveCharacterChange={setChar} />;
}
createRoot(document.getElementById('root')!).render(<App />);
