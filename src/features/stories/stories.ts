// Team stories per place (`artifacts.stories`): lenient parse, one lazy fetch, links only. Never throws into the UI.
import { useEffect, useState } from 'react'
import { fetchBoundedJson } from '../../lib/boundedJson'
import { isRecord } from '../../lib/guards'
import { getRelease } from '../places/release'

export type StoryType = 'video' | 'broadcast' | 'article'

export interface Story {
  title: string
  type: StoryType
  /** YYYY-MM-DD. */
  date: string
  /** https link only. */
  url: string
  /** Sheet row number. */
  row: number
}

export const STORIES_MAX_BYTES = 64 * 1024

export const STORY_TYPE_LABEL: Record<StoryType, string> = {
  video: 'Video',
  broadcast: 'Broadcast',
  article: 'Article',
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

function isStoryType(value: unknown): value is StoryType {
  return typeof value === 'string' && Object.hasOwn(STORY_TYPE_LABEL, value)
}

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

/** Lenient parse: malformed entries are dropped and order is kept (newest first), never throws. */
export function parseStories(raw: unknown): Map<string, Story[]> {
  const out = new Map<string, Story[]>()
  if (!isRecord(raw) || !isRecord(raw.places)) return out
  for (const [placeId, list] of Object.entries(raw.places)) {
    if (!placeId || !Array.isArray(list)) continue
    const stories: Story[] = []
    for (const e of list) {
      if (!isRecord(e)) continue
      const { title, type, date, url, row } = e
      if (typeof title !== 'string' || !title.trim()) continue
      if (!isStoryType(type)) continue
      if (typeof date !== 'string' || !DAY.test(date)) continue
      if (typeof url !== 'string' || !isHttps(url)) continue
      if (typeof row !== 'number' || !Number.isFinite(row)) continue
      stories.push({ title: title.trim(), type, date, url, row })
    }
    if (stories.length) out.set(placeId, stories)
  }
  return out
}

/** The link's host without a leading "www.", or '' if the link does not parse. */
export function storyHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

let shared: Promise<Map<string, Story[]>> | null = null

/** One fetch per page, started on first call; a release without the artifact gives an empty map. Any failure also gives an empty map (and retries next time). */
export function getStories(): Promise<Map<string, Story[]>> {
  shared ??= getRelease()
    .then(async (release) => {
      if (!release.storiesUrl) return new Map<string, Story[]>()
      return parseStories(
        await fetchBoundedJson(release.storiesUrl, {
          signal: new AbortController().signal,
          maxBytes: STORIES_MAX_BYTES,
          label: 'Stories',
          budgetMessage: 'Stories exceed the download budget.',
        }),
      )
    })
    .catch(() => {
      shared = null
      return new Map<string, Story[]>()
    })
  return shared
}

/** Test helper: forgets the shared load. */
export function resetStories() {
  shared = null
}

const NONE: Story[] = []

/** The place's stories, newest first; empty while loading, when there are none, and on any failure. */
export function useStories(placeId: string): Story[] {
  const [all, setAll] = useState<Map<string, Story[]> | null>(null)
  useEffect(() => {
    let live = true
    void getStories().then((m) => live && setAll(m))
    return () => {
      live = false
    }
  }, [])
  return all?.get(placeId) ?? NONE
}
