import { getMockStore, mockThreadDetail } from "@/mock/messaging";
import type {
  ContactMatch,
  DirectoryPerson,
  InboxThread,
  ThreadDetail,
} from "@/types/messaging";
import {
  isMockMessagingEnabled,
  MOCK_VIEWER_ID,
} from "@/lib/mock-messaging-config";

const MOCK_LATENCY_OPTIONS = [260, 340, 420];

async function mockLatency() {
  const latency =
    MOCK_LATENCY_OPTIONS[
      Math.floor(Math.random() * MOCK_LATENCY_OPTIONS.length)
    ];
  return new Promise((resolve) => setTimeout(resolve, latency));
}

export async function isMockMessagingBranchEnabled() {
  return isMockMessagingEnabled;
}

export async function fetchMockInboxThreads() {
  const startedAt = Date.now();
  await mockLatency();
  const store = getMockStore();
  const elapsedMs = Date.now() - startedAt;
  console.log(`[mock] fetchInboxThreads took ${elapsedMs}ms`);
  return [...store.threads];
}

export async function fetchMockContactMatches() {
  const startedAt = Date.now();
  await mockLatency();
  const store = getMockStore();
  const elapsedMs = Date.now() - startedAt;
  console.log(`[mock] fetchContactMatches took ${elapsedMs}ms`);
  return [...store.contactMatches];
}

export async function fetchMockPeopleDirectory() {
  const startedAt = Date.now();
  await mockLatency();
  const store = getMockStore();
  const elapsedMs = Date.now() - startedAt;
  console.log(`[mock] fetchPeopleDirectory took ${elapsedMs}ms`);
  return [...store.people];
}

export async function mockFetchThreadDetail(
  threadId: string,
): Promise<ThreadDetail | null> {
  const startedAt = Date.now();
  await mockLatency();
  const detail = mockThreadDetail(threadId);
  const elapsedMs = Date.now() - startedAt;
  console.log(`[mock] fetchThreadDetail took ${elapsedMs}ms`);
  return detail;
}

export { MOCK_VIEWER_ID };
