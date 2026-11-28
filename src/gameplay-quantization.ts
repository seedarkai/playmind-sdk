/** Public protocol subset only; no quantization algorithm or trained model claim. */
export const SGMQ_MIX_TOPOLOGIES = ['layered', 'sequential', 'embedded', 'economic-coupling', 'meta-progression', 'role-split', 'world-spatial'] as const;
export type SgmqMixTopology = (typeof SGMQ_MIX_TOPOLOGIES)[number];
export type SgmqWorldRole = 'portable-activity' | 'venue-activity' | 'persistent-business' | 'personal-world' | 'big-world' | 'learning-world';
