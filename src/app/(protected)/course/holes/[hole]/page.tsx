import { notFound } from "next/navigation";
import {
  FROZEN_REVIEW_EXPECTED_COUNT,
  getFrozenReviewRecommendationsForHole,
  getFrozenReviewSnapshot,
} from "@/lib/course/frozen-review-snapshot";
import {
  getGoogleMapsApiKey,
  getHole4Camera,
} from "@/lib/course/hole-4-camera";
import {
  assertHole4RecommendationCount,
  serializeHoleRecommendations,
} from "@/lib/course/hole-workspace-state";
import { CourseHoleWorkspace } from "@/components/course/course-workspace";

type PageProps = {
  params: { hole: string };
};

export default async function CourseHolePage({ params }: PageProps) {
  const hole = Number.parseInt(params.hole, 10);

  if (!Number.isInteger(hole) || hole !== 4) {
    notFound();
  }

  const [rows, snapshot] = await Promise.all([
    getFrozenReviewRecommendationsForHole(4),
    getFrozenReviewSnapshot(),
  ]);

  const recommendations = serializeHoleRecommendations(rows);
  assertHole4RecommendationCount(recommendations);

  const camera = getHole4Camera();
  const mapsApiKey = getGoogleMapsApiKey();

  return (
    <CourseHoleWorkspace
      holeNumber={4}
      recommendations={recommendations}
      snapshotLabel="Frozen review — not finalized"
      totalSnapshotCount={
        snapshot.batch.recommendation_count ?? FROZEN_REVIEW_EXPECTED_COUNT
      }
      advancedReviewHref="/strategic-plan/documents/import/review"
      mapsApiKey={mapsApiKey}
      cameraStatus={camera.status}
      camera={
        camera.status === "configured"
          ? {
              lat: camera.center.lat,
              lng: camera.center.lng,
              zoom: camera.zoom,
              heading: camera.heading,
              tilt: camera.tilt,
            }
          : null
      }
    />
  );
}
