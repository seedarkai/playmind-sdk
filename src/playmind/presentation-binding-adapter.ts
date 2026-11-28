import { isSeedarkPresentationConfig, type SeedarkFilmPresentation } from '../engine/SeedarkPresentation';
import type { InteractionCapabilitySnapshot } from '../interaction-gameplay-contract';
import type { CompiledPlayMindGameplay } from './gameplay-definition-compiler';
import { playMindDigest } from './integrity';
import { PlayMindRequestError, validPlayMindIdentity } from './request-parser';

export interface PlayMindFilmAssetManifest {
  readonly id: string;
  readonly assets: readonly {
    assetId: string;
    poster: Readonly<{ url: string; sha256: string }>;
    video?: Readonly<{ url: string; sha256: string }>;
  }[];
}

export interface PlayMindPresentationAdmission {
  readonly definitionDigest: string;
  readonly runtimeVersion: string;
  readonly capabilitySnapshotId: string;
  readonly presentationDigest: string;
  readonly manifestDigest: string;
  readonly policyBindingDigest: string;
}

export interface PlayMindPresentationBinding {
  readonly schema: 'playmind-presentation-binding-v1';
  readonly definitionDigest: string;
  readonly runtimeVersion: string;
  readonly capabilitySnapshotId: string;
  readonly presentationDigest: string;
  readonly manifestDigest: string;
  readonly policyBindingDigest: string;
  readonly presentation: SeedarkFilmPresentation;
  readonly eventBindings: readonly {
    kernelInstanceId: string; eventId: string; presentationEventId: string;
  }[];
  readonly authority: 'seedark-engine';
  readonly publication: 'blocked';
  readonly rewardsGranted: false;
  readonly execution: {
    assetsLoaded: false; spatialAlignmentVerified: false; gameplayExecuted: false;
  };
}

export interface PlayMindGameplayPresentationAdapter {
  readonly id: string;
  readonly bindingDigest: string;
  materialize(compiled: CompiledPlayMindGameplay, snapshot: InteractionCapabilitySnapshot): PlayMindPresentationBinding;
  restore(compiled: CompiledPlayMindGameplay, snapshot: InteractionCapabilitySnapshot, value: unknown): PlayMindPresentationBinding;
}

const sha = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
function freeze<T>(value: T): T {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
const invalid = (code: string): never => { throw new PlayMindRequestError(code, 422); };

/** Host-only sidecar. Neither model output nor a URL/manifest hash grants runtime
 * admission. The host must check current artifact, asset and calibration policy.
 * This does not install an event listener or certify media/geometry alignment. */
export function createPlayMindFilmPresentationAdapter(options: {
  readonly id: string;
  readonly runtimeVersion: string;
  readonly capabilitySnapshotId: string;
  readonly presentation: SeedarkFilmPresentation;
  readonly manifest: PlayMindFilmAssetManifest;
  readonly kernelProfiles: readonly { kernelId: string; version: string; profileId: string }[];
  readonly eventBindings: readonly { kernelId: string; eventId: string; presentationEventId: string }[];
  readonly admit: (binding: PlayMindPresentationAdmission) => boolean;
}): PlayMindGameplayPresentationAdapter {
  if (![options.id, options.runtimeVersion, options.capabilitySnapshotId].every(validPlayMindIdentity)
      || !isSeedarkPresentationConfig(options.presentation)
      || typeof options.admit !== 'function') throw new Error('PRESENTATION_HOST_POLICY_REQUIRED');
  const policy = freeze(clone({ id: options.id, runtimeVersion: options.runtimeVersion,
    capabilitySnapshotId: options.capabilitySnapshotId, presentation: options.presentation,
    manifest: options.manifest, kernelProfiles: options.kernelProfiles, eventBindings: options.eventBindings }));
  const admit = options.admit;
  if (!policy.manifest || !validPlayMindIdentity(policy.manifest.id)
      || !Array.isArray(policy.manifest.assets) || policy.manifest.assets.length > 40
      || !Array.isArray(policy.kernelProfiles) || !policy.kernelProfiles.length || policy.kernelProfiles.length > 24
      || !Array.isArray(policy.eventBindings) || policy.eventBindings.length > 24)
    throw new Error('PRESENTATION_HOST_POLICY_INVALID');
  const assets = new Map<string, PlayMindFilmAssetManifest['assets'][number]>();
  for (const asset of policy.manifest.assets) {
    if (!asset || !validPlayMindIdentity(asset.assetId) || assets.has(asset.assetId)
        || !asset.poster || typeof asset.poster.url !== 'string' || !sha(asset.poster.sha256)
        || (asset.video !== undefined && (!asset.video || typeof asset.video.url !== 'string' || !sha(asset.video.sha256))))
      throw new Error('PRESENTATION_MANIFEST_INVALID');
    assets.set(asset.assetId, asset);
  }
  const requireAsset = (assetId: string, posterUrl: string, videoUrl?: string) => {
    const admitted = assets.get(assetId);
    if (!admitted || admitted.poster.url !== posterUrl || (videoUrl !== undefined && admitted.video?.url !== videoUrl))
      throw new Error('PRESENTATION_ASSET_NOT_IN_MANIFEST');
  };
  requireAsset(policy.presentation.background.assetId, policy.presentation.background.posterUrl, policy.presentation.background.videoUrl);
  for (const clip of policy.presentation.clips ?? []) requireAsset(clip.asset.assetId, clip.asset.posterUrl, clip.asset.videoUrl);
  for (const mask of policy.presentation.occluders ?? []) requireAsset(mask.assetId, mask.imageUrl);
  const profiles = new Set<string>();
  for (const profile of policy.kernelProfiles) {
    if (!profile || ![profile.kernelId, profile.version, profile.profileId].every(validPlayMindIdentity))
      throw new Error('PRESENTATION_PROFILE_INVALID');
    const key = JSON.stringify([profile.kernelId, profile.version, profile.profileId]);
    if (profiles.has(key)) throw new Error('PRESENTATION_PROFILE_DUPLICATE');
    profiles.add(key);
  }
  const clips = new Set((policy.presentation.clips ?? []).map(clip => clip.eventId));
  const events = new Set<string>();
  for (const event of policy.eventBindings) {
    if (!event || ![event.kernelId, event.eventId, event.presentationEventId].every(validPlayMindIdentity)
        || !clips.has(event.presentationEventId)) throw new Error('PRESENTATION_EVENT_INVALID');
    const key = JSON.stringify([event.kernelId, event.eventId]);
    if (events.has(key)) throw new Error('PRESENTATION_EVENT_DUPLICATE');
    events.add(key);
  }
  const presentationDigest = playMindDigest(policy.presentation);
  const manifestDigest = playMindDigest(policy.manifest);
  const bindingDigest = playMindDigest(policy);

  const materialize = (compiled: CompiledPlayMindGameplay, snapshot: InteractionCapabilitySnapshot): PlayMindPresentationBinding => {
    if (snapshot.id !== policy.capabilitySnapshotId || snapshot.runtimeVersion !== policy.runtimeVersion
        || compiled.runtimeVersion !== policy.runtimeVersion
        || compiled.definition.capabilitySnapshotId !== snapshot.id
        || compiled.definitionDigest !== playMindDigest(compiled.definition))
      return invalid('PRESENTATION_RUNTIME_BINDING_MISMATCH');
    if (compiled.definition.ui.profile !== 'spatial-action'
        || !compiled.definition.actions.some(action => action.coordinateSpace === 'world')
        || compiled.definition.actions.some(action => !['world', 'none'].includes(action.coordinateSpace)))
      return invalid('PRESENTATION_SPATIAL_ADAPTER_REQUIRED');
    const eventBindings: PlayMindPresentationBinding['eventBindings'][number][] = [];
    for (const kernel of compiled.definition.kernels) {
      if (!profiles.has(JSON.stringify([kernel.kernelId, kernel.version, kernel.profileId])))
        return invalid('PRESENTATION_KERNEL_NOT_ADMITTED');
      const matches = snapshot.kernels.filter(capability => capability.atomId === kernel.atomId
        && capability.kernelId === kernel.kernelId && capability.version === kernel.version);
      if (matches.length !== 1 || matches[0].availability !== 'implemented' || !matches[0].profileIds.includes(kernel.profileId))
        return invalid('PRESENTATION_KERNEL_NOT_ADMITTED');
      for (const mapping of policy.eventBindings.filter(event => event.kernelId === kernel.kernelId)) {
        if (!matches[0].eventIds.includes(mapping.eventId)) return invalid('PRESENTATION_NATIVE_EVENT_UNAVAILABLE');
        eventBindings.push({kernelInstanceId: kernel.instanceId, eventId: mapping.eventId, presentationEventId: mapping.presentationEventId});
      }
    }
    if ([...clips].some(eventId => !eventBindings.some(binding => binding.presentationEventId === eventId)))
      return invalid('PRESENTATION_CLIP_BINDING_MISSING');
    const admission = freeze({ definitionDigest: compiled.definitionDigest, runtimeVersion: snapshot.runtimeVersion,
      capabilitySnapshotId: snapshot.id, presentationDigest, manifestDigest, policyBindingDigest: bindingDigest });
    if (admit(admission) !== true) return invalid('PRESENTATION_HOST_ADMISSION_REQUIRED');
    return freeze({ schema: 'playmind-presentation-binding-v1' as const, ...admission,
      presentation: clone(policy.presentation), eventBindings, authority: 'seedark-engine' as const,
      publication: 'blocked' as const, rewardsGranted: false as const,
      execution: {assetsLoaded: false as const, spatialAlignmentVerified: false as const, gameplayExecuted: false as const} });
  };
  return Object.freeze({ id: policy.id, bindingDigest, materialize,
    restore(compiled: CompiledPlayMindGameplay, snapshot: InteractionCapabilitySnapshot, value: unknown) {
      const expected = materialize(compiled, snapshot);
      if (!value || typeof value !== 'object' || Array.isArray(value) || playMindDigest(value) !== playMindDigest(expected))
        return invalid('STORED_PRESENTATION_BINDING_INVALID');
      return expected;
    },
  });
}
