import Settings from "../model/Settings.js";
import { deleteCache } from "./redis.js";

export const PUBLIC_SETTINGS_CACHE_KEY = "cache:/api/settings";

// Returns the single settings document, creating it with defaults on first use.
export const getSettings = async (session) => {
    const settings = await Settings.findOneAndUpdate(
        { _id: "store" },
        { $setOnInsert: { _id: "store" } },
        { returnDocument: "after", upsert: true, setDefaultsOnInsert: true, session }
    );
    return settings;
};

export const invalidateSettingsCache = () => deleteCache([PUBLIC_SETTINGS_CACHE_KEY]);
