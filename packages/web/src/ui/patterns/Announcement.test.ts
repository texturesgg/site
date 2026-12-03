import { describe, expect, it } from "vitest";
import { ANNOUNCEMENTS, type AnnouncementItem, selectAnnouncement } from "./Announcement";

const FIXTURE: readonly AnnouncementItem[] = [
  {
    id: "first-promo",
    message: "First promo.",
    links: [{ to: "/tools/blender", label: "Get tgg-blender" }],
    startsAt: "2026-12-01T00:00:00Z",
    endsAt: "2026-12-26T00:00:00Z",
  },
  {
    id: "second-promo",
    message: "Second promo.",
    links: [
      { to: "/advent-2026", label: "Advent" },
      { to: "/competition", label: "Competition" },
    ],
    startsAt: "2026-12-01T00:00:00Z",
    endsAt: "2027-01-10T00:00:00Z",
  },
];

describe("selectAnnouncement", () => {
  it("highlights tgg-blender right now on the home page", () => {
    const selected = selectAnnouncement({
      now: Date.parse("2026-12-03T12:00:00Z"),
      pathname: "/",
    });
    expect(selected?.id).toBe("tgg-blender-launch");
    expect(ANNOUNCEMENTS[0]?.links[0]?.to).toBe("/tools/blender");
  });

  it("falls through to the next scheduled item once the higher-priority item expires", () => {
    const selected = selectAnnouncement({
      items: FIXTURE,
      now: Date.parse("2026-12-26T00:00:00Z"),
      pathname: "/",
    });
    expect(selected?.id).toBe("second-promo");
  });

  it("skips items before startsAt and returns null when all windows expire", () => {
    expect(
      selectAnnouncement({
        items: FIXTURE,
        now: Date.parse("2026-11-30T23:59:59Z"),
        pathname: "/",
      })
    ).toBeNull();
    expect(
      selectAnnouncement({
        items: FIXTURE,
        now: Date.parse("2027-01-10T00:00:00Z"),
        pathname: "/",
      })
    ).toBeNull();
  });

  it("hides on dismissal or when already viewing a target route", () => {
    const now = Date.parse("2026-12-10T00:00:00Z");
    expect(
      selectAnnouncement({
        items: FIXTURE,
        now,
        pathname: "/",
        dismissedIds: ["first-promo"],
      })
    ).toBeNull();
    expect(
      selectAnnouncement({
        items: FIXTURE,
        now,
        pathname: "/tools/blender",
      })
    ).toBeNull();
    expect(
      selectAnnouncement({
        items: FIXTURE,
        now,
        pathname: "/tools/blender/extra",
      })
    ).toBeNull();
  });
});
