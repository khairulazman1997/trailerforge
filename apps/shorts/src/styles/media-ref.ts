// Media names and the staged-media map, without React (scripts/stage.ts runs in Node)
export type MediaInfo = {
  src: string;
  kind: 'image' | 'video';
  width: number;
  height: number;
  duration?: number;
};
export type MediaMap = Record<string, MediaInfo>;

// "footage:x" / "image:x" in split tags name the kind; the name alone otherwise
export const mediaName = (ref: string) => ref.replace(/^(footage|image):/, '');
