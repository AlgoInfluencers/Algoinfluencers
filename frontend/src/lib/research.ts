export const stances = ['Support', 'Oppose', 'Unclear'] as const;
export type Stance = typeof stances[number];
export type Model = 'ic' | 'lt';
export type Post = {
  id: string;
  seed: number;
  window: 'Early' | 'Late';
  caption: string;
  imageContext: string;
  text: Stance;
  multimodal: Stance;
};
export type Scenario = {
  name: string;
  nodes: number[];
  edges: [number, number][];
  flagged: number[];
  posts: Post[];
};

const nodes = Array.from({ length: 48 }, (_, id) => id + 1);

export const demo: Scenario = {
  name: 'Transit fare debate',
  nodes,
  edges: nodes.flatMap((node): [number, number][] => {
    const cluster = Math.floor((node - 1) / 12) * 12;
    const links: [number, number][] = [1, 3, 5].map(
      offset => [node, cluster + (node - 1 + offset) % 12 + 1]
    );
    if (node % 12 === 2 || node % 12 === 6) links.push([node, (node + 11) % 48 + 1]);
    if (node % 12 === 2) links.push([node, (node + 23) % 48 + 1]);
    return links;
  }),
  flagged: [2, 14, 26, 38],
  posts: [
    { id: 'p1', seed: 1, window: 'Early', caption: 'Great decision 👏', imageContext: 'A commuter turns out empty pockets under the new fare notice.', text: 'Support', multimodal: 'Oppose' },
    { id: 'p2', seed: 8, window: 'Early', caption: 'Higher fares are worth it if the trains run on time.', imageContext: 'An infographic compares planned service frequencies.', text: 'Support', multimodal: 'Support' },
    { id: 'p3', seed: 13, window: 'Early', caption: 'Prices up again. Enough.', imageContext: 'A photo shows a protest beside a ticket counter.', text: 'Oppose', multimodal: 'Oppose' },
    { id: 'p4', seed: 25, window: 'Early', caption: 'Here’s what changed today.', imageContext: 'A station notice lists old and new fares.', text: 'Unclear', multimodal: 'Unclear' },
    { id: 'p5', seed: 28, window: 'Late', caption: 'Exactly what commuters asked for.', imageContext: 'A comic shows a commuter forced to walk to work.', text: 'Support', multimodal: 'Oppose' },
    { id: 'p6', seed: 37, window: 'Late', caption: 'Fund the extra routes.', imageContext: 'A map shows the new routes reaching underserved suburbs.', text: 'Support', multimodal: 'Support' },
    { id: 'p7', seed: 43, window: 'Late', caption: 'No fare hike.', imageContext: 'A poster advertises a rally against higher fares.', text: 'Oppose', multimodal: 'Oppose' },
    { id: 'p8', seed: 19, window: 'Late', caption: 'Update from the transit authority.', imageContext: 'A screenshot shows the date of the next public hearing.', text: 'Unclear', multimodal: 'Unclear' },
  ],
};

export const trialCount = 32;

function random(trial: number, source: number, target: number) {
  let value = Math.imul(trial + 1, 0x9e3779b1) ^ Math.imul(source + 1, 0x85ebca77) ^ Math.imul(target + 1, 0xc2b2ae3d);
  value = Math.imul(value ^ value >>> 16, 0x45d9f3b);
  value = Math.imul(value ^ value >>> 16, 0x45d9f3b);
  return ((value ^ value >>> 16) >>> 0) / 0x100000000;
}

function neighborsFor(nodes: number[], edges: Scenario['edges']) {
  const outgoing = new Map(nodes.map(node => [node, [] as number[]]));
  for (const [source, target] of edges) outgoing.get(source)?.push(target);
  return outgoing;
}

function cascade(scenario: Scenario, seed: number, excluded: number[], model: Model, probability: number, steps: number, trial: number) {
  const rejected = new Set(excluded);
  const nodes = scenario.nodes.filter(node => !rejected.has(node));
  const edges = scenario.edges.filter(([a, b]) => !rejected.has(a) && !rejected.has(b));
  const outgoing = neighborsFor(nodes, edges);
  const incoming = neighborsFor(nodes, edges.map(([a, b]) => [b, a]));
  const active = new Set([seed]);
  let frontier = [seed];
  const history = [1];
  for (let step = 1; step <= steps; step++) {
    const next = new Set<number>();
    if (model === 'ic') {
      for (const source of frontier) {
        for (const target of outgoing.get(source) ?? []) {
          if (!active.has(target) && random(trial, source, target) < probability) next.add(target);
        }
      }
    } else {
      for (const node of nodes) {
        const parents = incoming.get(node) ?? [];
        if (active.has(node) || !parents.length) continue;
        const influence = parents.filter(parent => active.has(parent)).length / parents.length;
        if (influence >= 0.2 + random(trial, node, 0) * 0.65) next.add(node);
      }
    }
    for (const node of next) active.add(node);
    frontier = [...next];
    history.push(active.size);
  }
  return history;
}

export function compare(scenario: Scenario, seed: number, model: Model, probability: number, steps: number) {
  const flagged = scenario.flagged.filter(node => node !== seed);
  const controls = new Set(scenario.nodes.filter(node => node !== seed && !scenario.flagged.includes(node)));
  const degrees = new Map(scenario.nodes.map(node => [node, 0]));
  for (const [source, target] of scenario.edges) {
    degrees.set(source, (degrees.get(source) ?? 0) + 1);
    degrees.set(target, (degrees.get(target) ?? 0) + 1);
  }
  const matched = flagged.map(node => {
    const degree = degrees.get(node) ?? 0;
    const distance = (candidate: number) => Math.abs((degrees.get(candidate) ?? 0) - degree);
    const match = [...controls].sort((a, b) => distance(a) - distance(b) || a - b)[0];
    controls.delete(match);
    return match;
  });

  return [[], flagged, matched].map(excluded => {
    const values = Array<number>(steps + 1).fill(0);
    for (let trial = 0; trial < trialCount; trial++) {
      cascade(scenario, seed, excluded, model, probability, steps, trial).forEach((value, step) => {
        values[step] += value / trialCount;
      });
    }
    return { values, final: values[steps], excluded };
  });
}

export function parseScenario(value: unknown): Scenario {
  if (!value || typeof value !== 'object') throw new Error('Expected a dataset object.');
  const { name, nodes, edges, flagged, posts } = value as Partial<Scenario>;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      !Array.isArray(nodes) || nodes.length < 2 || nodes.length > 100 ||
      nodes.some(node => !Number.isSafeInteger(node) || node < 1 || node > 2147483647) ||
      new Set(nodes).size !== nodes.length) throw new Error('Use a name and 2–100 distinct positive integer node IDs.');
  const ids = new Set(nodes);
  if (!Array.isArray(edges) || edges.length > 600 ||
      edges.some(edge => !Array.isArray(edge) || edge.length !== 2 || !ids.has(edge[0]) || !ids.has(edge[1]) || edge[0] === edge[1]) ||
      new Set(edges.map(edge => edge.join(','))).size !== edges.length) throw new Error('Use up to 600 unique directed edges between distinct nodes.');
  if (!Array.isArray(flagged) || new Set(flagged).size !== flagged.length ||
      flagged.some(node => !ids.has(node)) || flagged.length * 2 >= nodes.length) throw new Error('Flagged nodes must be unique and fewer than half the network.');
  if (!Array.isArray(posts) || !posts.length || posts.length > 20 ||
      posts.some(post => !post || typeof post !== 'object' || typeof post.id !== 'string' || !post.id.trim() ||
        post.id.length > 80 || !ids.has(post.seed) || !['Early', 'Late'].includes(post.window) ||
        typeof post.caption !== 'string' || post.caption.length > 500 ||
        typeof post.imageContext !== 'string' || post.imageContext.length > 500 ||
        !stances.includes(post.text) || !stances.includes(post.multimodal)) ||
      new Set(posts.map(post => post.id)).size !== posts.length) throw new Error('Use 1–20 valid posts with unique IDs, a seed, a time window, and both stance labels.');
  return { name, nodes, edges, flagged, posts };
}
