import type { SubjectSlug } from "@/lib/types";

/**
 * Year 1 (advanced Grade 2–3) scope, used by the shell for the Roadmap and the
 * Quest Hub islands until the Sprint 2 seeder loads full content into Supabase.
 */
export type ChapterOutline = { title: string; pearls: string[] };

export const CURRICULUM_OUTLINE: Record<SubjectSlug, ChapterOutline[]> = {
  math: [
    { title: "Place Value & Number Architecture", pearls: ["Base-10 bundling", "Comparing magnitudes", "Mental compensation", "Alien counting (base-5 and binary)"] },
    { title: "Visual Algebra & Expressions", pearls: ["Balance scales", "Bar-model word problems", "Parentheses as grouping rules", "Working backwards"] },
    { title: "Geometry, Perimeter & Spatial Proof", pearls: ["Polygons & angles", "Irregular perimeter puzzles", "Area via tiling", "Polyominoes & symmetry"] },
    { title: "Combinatorics & Logic", pearls: ["Venn diagrams", "Systematic counting (tree diagrams)", "Truth-teller / liar puzzles", "Multiplication as arrays & scaling"] },
  ],
  ela: [
    { title: "The Architecture of Language", pearls: ["8 parts of speech as characters", "Subject / predicate polarity", "Active vs. passive voice"] },
    { title: "Etymology & Word Power", pearls: ["bio & geo", "tele & port", "struct & more roots"] },
    { title: "Poetics & Analytical Reading", pearls: ["Metaphor vs. simile", "Rhythm & alliteration", "Author intent & character motivation"] },
    { title: "Structured Persuasion", pearls: ["Claim, Evidence, Reasoning (oral)", "CER in a 4–5 sentence paragraph"] },
  ],
  science: [
    { title: "Matter & Molecular Behavior", pearls: ["States of matter", "Density & buoyancy", "Mixtures vs. chemical reactions"] },
    { title: "Forces, Energy & Simple Machines", pearls: ["Gravity & friction", "Levers, pulleys, inclined planes", "Kinetic vs. potential energy"] },
    { title: "Earth Systems & Ecosystems", pearls: ["Water cycle & weather prediction", "Food webs & trophic cascades", "Plate tectonics & erosion"] },
    { title: "Computational Thinking", pearls: ["Algorithms & sequencing", "Loops", "Conditionals (if / then)", "Debugging"] },
  ],
  humanities: [
    { title: "Maps, Geography & Human Settlement", pearls: ["Reading topographic & political maps", "Why civilizations formed near rivers"] },
    { title: "Ancient Innovation & Trade", pearls: ["Writing systems", "Currency vs. barter", "Aqueducts, pyramids & the Silk Road"] },
    { title: "Economics & Civic Systems", pearls: ["Scarcity & opportunity cost", "Supply & demand", "How laws solve shared problems"] },
  ],
};

/** Daily 75–80 minute routine. Block 3 rotates by weekday; block 4 alternates AV check / OSCE. */
export function routineFor(date: Date) {
  const day = date.getDay(); // 0 Sun … 6 Sat
  const rotating =
    day === 1 || day === 3 ? "ELA & Etymology" : day === 2 || day === 4 ? "Science / Coding" : day === 5 ? "Global History & Maps" : null;
  const osceDay = day === 3 || day === 5;
  if (!rotating) {
    return {
      weekend: true as const,
      blocks: [{ label: "Weekend Deep Dive (optional)", minutes: 60, mode: "Off-screen project", detail: "Hands-on build, museum or nature walk, or a family strategy game." }],
    };
  }
  return {
    weekend: false as const,
    blocks: [
      { label: "Decompression & Spark", minutes: 10, mode: "Off-screen", detail: "Snack and one oral brain teaser or riddle." },
      { label: "Core Pearl A: Math & Logic", minutes: 25, mode: "App + whiteboard", detail: "10-min visual concept, then 15 min of interactive problems." },
      { label: `Core Pearl B: ${rotating}`, minutes: 25, mode: "Book / hands-on + app", detail: "Today's rotating subject." },
      osceDay
        ? { label: "Junior OSCE Station", minutes: 15, mode: "Parent-led", detail: "One 5-minute roleplay station, graded on the 6-point rubric." }
        : { label: "Audio-Visual Check", minutes: 15, mode: "Interactive", detail: "Gamified AV quiz on this week's Pearls." },
    ],
  };
}
