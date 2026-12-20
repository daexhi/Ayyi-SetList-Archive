export interface TrackChapter {
  title: string;
  /** Seconds from the start of the mix. */
  startsAt: number;
}

export interface Setlist {
  id: string;
  title: string;
  /** Known duration label (e.g. "24:15"). Unknown durations load lazily from metadata. */
  duration?: string;
  audioUrl: string;
  tags: string[];
  bpm?: number;
  year?: number;
  notes?: string;
  tracklist?: TrackChapter[];
}

/** Playback state exposed by useAudioPlayer. */
export interface PlayerState {
  currentSetlist: Setlist;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  error: { trackId: string; message: string } | null;
}

export type VisualizerMode = 'bars' | 'waveform' | 'radial';
export type AccentTheme = 'cyan' | 'violet' | 'pink';
