'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { Activity, ArrowDownToLine, ArrowUpRight, FlaskConical, GitBranch, Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { compare, demo, parseScenario, stances, trialCount, type Model } from '@/lib/research';
import styles from './research.module.css';

const series = ['Full network', 'Flagged removed', 'Matched control'];
const colors = ['var(--accent)', 'var(--scenario-flagged)', 'var(--scenario-control)'];

function save(name: string, value: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function integer(value: number) {
  return value.toFixed(1);
}

export default function ResearchLab() {
  const input = useRef<HTMLInputElement>(null);
  const [scenario, setScenario] = useState(demo);
  const [postId, setPostId] = useState(demo.posts[0].id);
  const [window, setWindow] = useState<'All' | 'Early' | 'Late'>('All');
  const [model, setModel] = useState<Model>('ic');
  const [probability, setProbability] = useState(0.4);
  const [steps, setSteps] = useState(8);
  const [notice, setNotice] = useState('');
  const post = scenario.posts.find(item => item.id === postId) ?? scenario.posts[0];
  const posts = scenario.posts.filter(item => window === 'All' || item.window === window);

  const results = useMemo(() => {
    const bySeed = new Map<number, ReturnType<typeof compare>>();
    for (const { seed } of scenario.posts) {
      if (!bySeed.has(seed)) bySeed.set(seed, compare(scenario, seed, model, probability, steps));
    }
    return bySeed;
  }, [scenario, model, probability, steps]);

  const selected = results.get(post.seed)!;
  const chartMax = Math.max(5, Math.ceil(Math.max(...selected.map(result => result.final)) / 5) * 5);
  const changed = posts.filter(item => item.text !== item.multimodal).length;
  const gap = selected[2].final - selected[1].final;
  const groups = stances.map(stance => ({
    stance,
    stats: (['text', 'multimodal'] as const).map(field => {
      const members = posts.filter(item => item[field] === stance);
      const total = members.reduce((sum, item) => {
        const impact = results.get(item.seed)!;
        return sum + impact[2].final - impact[1].final;
      }, 0);
      return { count: members.length, gap: members.length ? (total / members.length).toFixed(1) : '—' };
    }),
  }));

  async function loadFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 250_000) throw new Error('Choose a JSON file smaller than 250 KB.');
      const next = parseScenario(JSON.parse(await file.text()));
      setScenario(next);
      setPostId(next.posts[0].id);
      setWindow('All');
      setNotice(`Loaded ${next.name}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to load this file.');
    }
  }

  function exportResults() {
    const csv = ['post_id,window,seed,text_stance,text_image_stance,model,probability,steps,trials,full_reach,flagged_removed_reach,matched_removed_reach'];
    for (const item of posts) {
      const reach = results.get(item.seed)!.map(result => integer(result.final));
      const safeId = /^[=+\-@\t\r\n]/.test(item.id) ? "'" + item.id : item.id;
      csv.push([`"${safeId.replaceAll('"', '""')}"`, item.window, item.seed, item.text, item.multimodal,
        model, model === 'ic' ? probability : '', steps, trialCount, ...reach].join(','));
    }
    save('algoinfluencers-results.csv', csv.join('\n'), 'text/csv');
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <a className={styles.brand} href="/" aria-label="AlgoInfluencers home">
          <Image src="/algoinfluencers-logo.webp" alt="" width={660} height={115} sizes="(max-width: 750px) 42vw, 196px" />
        </a>
        <nav aria-label="Main navigation">
          <a href="#experiment">Experiment</a>
          <a href="#method">Method</a>
          <a href="https://github.com/AlgoInfluencers/Algoinfluencers">GitHub <ArrowUpRight size={14} /></a>
        </nav>
      </header>

      <main className={styles.main}>
        <section className={styles.intro}>
          <div>
            <p className={styles.eyebrow}><FlaskConical size={15} /> INFLUENCE RESEARCH LAB</p>
            <h1>Follow the<br /><em>spread.</em></h1>
            <p className={styles.lede}>Explore how text and image stance labels change the way you interpret simulated reach across a social network.</p>
          </div>
          <div className={styles.dataset}>
            <p className={styles.label}>ACTIVE DATASET</p>
            <h2>{scenario.name}</h2>
            <p>{scenario === demo ? 'Synthetic demonstration' : 'Imported dataset'} · {scenario.nodes.length} accounts · {scenario.posts.length} posts</p>
            <div className={styles.actions}>
              <input ref={input} type="file" accept=".json,application/json" hidden onChange={event => {
                void loadFile(event.target.files?.[0]);
                event.target.value = '';
              }} />
              <button onClick={() => input.current?.click()}><Upload size={15} /> Import JSON</button>
              <button aria-label="Restore demo dataset" title="Restore demo dataset" onClick={() => {
                setScenario(demo); setPostId(demo.posts[0].id); setWindow('All'); setNotice('Demo restored.');
              }}><RotateCcw size={15} /></button>
            </div>
            {notice && <p className={styles.notice} role="status">{notice}</p>}
          </div>
        </section>

        <section className={styles.workspace} id="experiment">
          <div className={styles.toolbar}>
            <div><p className={styles.label}>EXPERIMENT</p><h2>Compare diffusion</h2></div>
            <button className={styles.export} onClick={exportResults}><ArrowDownToLine size={16} /> Export CSV</button>
          </div>
          <div className={styles.grid}>
            <aside className={styles.panel}>
              <h3><GitBranch size={17} /> Simulation setup</h3>
              <label>Time window
                <select value={window} onChange={event => {
                  const next = event.target.value as typeof window;
                  setWindow(next);
                  const first = scenario.posts.find(item => next === 'All' || item.window === next);
                  if (first && next !== 'All' && post.window !== next) setPostId(first.id);
                }}>
                  <option value="All">All posts</option>
                  <option value="Early" disabled={!scenario.posts.some(item => item.window === 'Early')}>Early</option>
                  <option value="Late" disabled={!scenario.posts.some(item => item.window === 'Late')}>Late</option>
                </select>
              </label>
              <label>Post and seed
                <select value={post.id} onChange={event => setPostId(event.target.value)}>
                  {posts.map(item => <option key={item.id} value={item.id}>{item.id} · Node {item.seed} · {item.caption}</option>)}
                </select>
              </label>
              <label>Diffusion model
                <select value={model} onChange={event => setModel(event.target.value as Model)}>
                  <option value="ic">Independent Cascade</option><option value="lt">Linear Threshold</option>
                </select>
              </label>
              {model === 'ic' && <label>Activation probability <b>{Math.round(probability * 100)}%</b>
                <input type="range" min="0" max="1" step="0.05" value={probability} onChange={event => setProbability(Number(event.target.value))} />
              </label>}
              <label>Time steps <b>{steps}</b>
                <input type="range" min="1" max="14" value={steps} onChange={event => setSteps(Number(event.target.value))} />
              </label>
            </aside>

            <div className={styles.panel}>
              <div className={styles.chartHeader}><div><h3><Activity size={17} /> Cumulative reach</h3><p>Mean activated accounts across {trialCount} runs</p></div><span>Seed {post.seed}</span></div>
              <div className={styles.metrics}>
                {selected.map((result, index) => <div key={series[index]}><small>{series[index]}</small><strong style={{ color: colors[index] }}>{integer(result.final)}</strong></div>)}
              </div>
              <div className={styles.chart} aria-label="Bar chart of average activated accounts by simulation step" role="img">
                {selected[0].values.map((_, step) => <div className={styles.step} key={step}>
                  <div className={styles.bars}>{selected.map((result, index) => <div key={series[index]} style={{
                    height: `${result.values[step] / chartMax * 100}%`, background: colors[index],
                  }} title={`Step ${step} · ${series[index]} · ${integer(result.values[step])} accounts`} />)}</div>
                  <small>{step}</small>
                </div>)}
              </div>
              <p className={styles.chartFoot}>Simulation step · Matched control minus flagged removed <strong>{gap > 0 ? '+' : ''}{integer(gap)} accounts</strong></p>
            </div>
          </div>

          <div className={styles.grid}>
            <article className={styles.panel}>
              <h3><ImageIcon size={17} aria-hidden="true" /> Selected post</h3>
              <p className={styles.caption}>“{post.caption}”</p>
              <p className={styles.context}>{post.imageContext}</p>
              <dl className={styles.labels}><div><dt>Text only</dt><dd>{post.text}</dd></div><div><dt>Text + image</dt><dd>{post.multimodal}</dd></div></dl>
            </article>
            <section className={styles.panel}>
              <h3>Amplification by stance</h3>
              <p className={styles.context}>{changed} of {posts.length} posts change stance labels when image context is included. Values show mean reach difference between matched control and flagged removal.</p>
              <table className={styles.table}><thead><tr><th scope="col">Stance</th><th scope="col">Text only</th><th scope="col">Text + image</th></tr></thead>
                <tbody>{groups.map(group => <tr key={group.stance}><th scope="row">{group.stance}</th>
                  {group.stats.map((stat, index) => <td key={index}>{stat.gap}<small>{stat.count} {stat.count === 1 ? 'post' : 'posts'}</small></td>)}
                </tr>)}</tbody>
              </table>
            </section>
          </div>
        </section>

        <section className={styles.method} id="method">
          <div><p className={styles.label}>METHOD</p><h2>How to read this experiment</h2></div>
          <p>Each run keeps the seed and random draws fixed across scenarios. The control excludes the same number of unflagged nodes, matched by closest total degree. The demo ships with authored stance labels and account flags. Imported datasets supply those fields directly. Results describe simulated reach under these settings.</p>
          <button onClick={() => save('algoinfluencers-example.json', JSON.stringify(demo, null, 2), 'application/json')}><ArrowDownToLine size={16} /> Download dataset template</button>
        </section>
      </main>
    </div>
  );
}
