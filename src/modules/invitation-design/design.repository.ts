import 'server-only';
import { Wedding } from '@/modules/onboarding/onboarding.model';
import { connectMongoDB } from '@/server/mongodb';
import type { Design } from '@/modules/invitation-design/design.schema';

function scope(weddingId: string) {
  return { _id: weddingId, state: { $in: ['ACTIVE', 'DRAFT'] as const } };
}

export async function readDesign(weddingId: string, publishedOnly = false) {
  await connectMongoDB();
  return Wedding.findOne(scope(weddingId))
    .select(
      publishedOnly
        ? 'invitationDesign.published'
        : 'invitationDesign couple weddingDate undecided',
    )
    .lean();
}

export async function writeDesign(weddingId: string, rev: number, draft: Design, publish: boolean) {
  await connectMongoDB();
  // The first save must match an untouched wedding. No upsert and no second write to publish.
  const updated = await Wedding.updateOne(
    { ...scope(weddingId), 'invitationDesign.rev': rev === 0 ? { $exists: false } : rev },
    {
      $set: {
        'invitationDesign.draft': draft,
        ...(publish
          ? { 'invitationDesign.published': draft, 'invitationDesign.publishedAt': new Date() }
          : {}),
      },
      $inc: { 'invitationDesign.rev': 1 },
    },
    { runValidators: true },
  );
  return updated.modifiedCount === 1;
}
