import * as THREE from 'three';
import type { Mats } from './materials';
import type { HoloClock } from '../holo/holoMaterial';
import type { QualitySettings } from '../core/quality';
import type { AudioEngine } from '../core/audio';
import type { Door } from './components';

export interface Interactable {
  id: string;
  label: string;       // e.g. "Personnel Records"
  verb?: string;       // e.g. "Access"
  object: THREE.Object3D;   // object (on layer 1) that is raycast
  reach: number;       // metres from the player that interaction is allowed
  activate: () => void;
  setHover?: (on: boolean) => void;
}

export interface BuildCtx {
  M: Mats; clock: HoloClock; q: QualitySettings; audio: AudioEngine;
  open: (section: string, item?: string) => void;
  reducedMotion: () => boolean;
}

export interface RoomModule {
  group: THREE.Group;
  interactables: Interactable[];
  doors?: Door[];
  update?: (dt: number, t: number, camera: THREE.Camera) => void;
  dispose?: () => void;
}

export const INTERACT_LAYER = 1;
export function markInteractive(o: THREE.Object3D) { o.traverse(c => c.layers.enable(INTERACT_LAYER)); }
