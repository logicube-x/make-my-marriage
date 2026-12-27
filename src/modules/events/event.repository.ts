import 'server-only';
import type { ClientSession } from 'mongoose';
import { computeStartsAt } from '@/modules/events/event-time';
import { WeddingEvent } from '@/modules/events/event.model';
import type { EventStatus, EventVenue } from '@/modules/events/event.types';
import { connectMongoDB } from '@/server/mongodb';

export type StoredEvent = {
  id: string;
  name: string;
  description?: string;
  localDate?: string;
  localTime?: string;
  startsAt?: Date;
  venue?: EventVenue;
  status: EventStatus;
  rev: number;
};

function mapEvent(doc: {
  _id: { toString(): string };
  name: string;
  description?: string | null;
  localDate?: string | null;
  localTime?: string | null;
  startsAt?: Date | null;
  venue?: {
    name?: string | null;
    address?: string | null;
    landmark?: string | null;
    placeId?: string | null;
    point?: { type: 'Point'; coordinates: number[] } | null;
  } | null;
  status: EventStatus;
  rev: number;
}): StoredEvent {
  const venue: EventVenue = {};
  if (doc.venue?.name) venue.name = doc.venue.name;
  if (doc.venue?.address) venue.address = doc.venue.address;
  if (doc.venue?.landmark) venue.landmark = doc.venue.landmark;
  if (doc.venue?.placeId) venue.placeId = doc.venue.placeId;
  if (doc.venue?.point?.coordinates.length === 2) {
    const [lng, lat] = doc.venue.point.coordinates;
    if (typeof lng === 'number' && typeof lat === 'number') {
      venue.point = {
        type: 'Point',
        coordinates: [lng, lat],
      };
    }
  }

  return {
    id: doc._id.toString(),
    name: doc.name,
    ...(doc.description && { description: doc.description }),
    ...(doc.localDate && { localDate: doc.localDate }),
    ...(doc.localTime && { localTime: doc.localTime }),
    ...(doc.startsAt && { startsAt: doc.startsAt }),
    ...(Object.keys(venue).length && { venue }),
    status: doc.status,
    rev: doc.rev,
  };
}

export async function findActiveEvents(weddingId: string): Promise<StoredEvent[]> {
  await connectMongoDB();
  const docs = await WeddingEvent.find({ weddingId, removedAt: null })
    .select('name description localDate localTime startsAt venue status rev')
    .sort({ _id: 1 })
    .lean();
  return docs.map(mapEvent);
}

export async function hasActiveEvent(
  weddingId: string,
  eventIds: string[],
  session: ClientSession,
): Promise<boolean> {
  if (!eventIds.length) return false;
  const match = await WeddingEvent.exists({
    weddingId,
    _id: { $in: eventIds },
    removedAt: null,
  }).session(session);
  return Boolean(match);
}

export async function findActiveEventById(
  weddingId: string,
  eventId: string,
): Promise<StoredEvent | null> {
  await connectMongoDB();
  const doc = await WeddingEvent.findOne({ _id: eventId, weddingId, removedAt: null })
    .select('name description localDate localTime startsAt venue status rev')
    .lean();
  return doc ? mapEvent(doc) : null;
}

export async function findEventRevision(
  weddingId: string,
  eventId: string,
): Promise<{ rev: number } | null> {
  await connectMongoDB();
  const doc = await WeddingEvent.findOne({ _id: eventId, weddingId, removedAt: null })
    .select('rev')
    .lean();
  return doc ? { rev: doc.rev } : null;
}

export async function insertEvent(
  weddingId: string,
  fields: {
    name: string;
    description?: string;
    localDate?: string;
    localTime?: string;
    startsAt?: Date;
    venue?: EventVenue;
  },
): Promise<StoredEvent> {
  await connectMongoDB();
  const created = await WeddingEvent.create({
    weddingId,
    ...fields,
    status: 'SCHEDULED',
    rev: 0,
  });
  return mapEvent(created);
}

export async function updateEventAtomic(
  weddingId: string,
  eventId: string,
  expectedRev: number,
  updates: {
    set: Record<string, unknown>;
    unset: Record<string, 1>;
  },
): Promise<StoredEvent | null> {
  await connectMongoDB();
  const updateDoc: Record<string, unknown> = { $inc: { rev: 1 } };
  if (Object.keys(updates.set).length) updateDoc.$set = updates.set;
  if (Object.keys(updates.unset).length) updateDoc.$unset = updates.unset;

  const updated = await WeddingEvent.findOneAndUpdate(
    { _id: eventId, weddingId, removedAt: null, rev: expectedRev },
    updateDoc,
    { returnDocument: 'after', runValidators: true },
  )
    .select('name description localDate localTime startsAt venue status rev')
    .lean();
  return updated ? mapEvent(updated) : null;
}

export async function softRemoveEventAtomic(
  weddingId: string,
  eventId: string,
  expectedRev: number,
  session?: ClientSession,
): Promise<boolean> {
  await connectMongoDB();
  const result = await WeddingEvent.updateOne(
    { _id: eventId, weddingId, removedAt: null, rev: expectedRev },
    { $set: { removedAt: new Date() }, $inc: { rev: 1 } },
    session ? { session } : undefined,
  );
  return result.matchedCount === 1;
}

export async function insertEventNames(
  weddingId: string,
  functions: string[],
  session: ClientSession,
) {
  if (!functions.length) return;
  await WeddingEvent.insertMany(
    functions.map((name) => ({ weddingId, name })),
    { session },
  );
}

export async function recomputeEventStartsAt(
  weddingId: string,
  timeZone: string,
  session: ClientSession,
) {
  const scheduled = await WeddingEvent.find({
    weddingId,
    removedAt: null,
    localDate: { $type: 'string' },
    localTime: { $type: 'string' },
  })
    .select('localDate localTime')
    .session(session)
    .lean();

  const ops = scheduled.flatMap((event) => {
    const startsAt = computeStartsAt(
      event.localDate ?? undefined,
      event.localTime ?? undefined,
      timeZone,
    );
    if (!startsAt) return [];
    return [
      {
        updateOne: {
          filter: { _id: event._id, weddingId, removedAt: null },
          update: { $set: { startsAt } },
        },
      },
    ];
  });

  if (ops.length) {
    await WeddingEvent.bulkWrite(ops, { session });
  }
}
