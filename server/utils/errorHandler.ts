// Request fields that help debugging without identifying a player. Never add
// interactiveNonce, displayName, username, profileId, visitorId or ownerName here.
const SAFE_REQUEST_FIELDS = ["urlSlug", "assetId", "uniqueName", "sceneDropId", "webhookType"];

const pickSafeFields = (source: any) => {
  const picked: Record<string, unknown> = {};
  for (const key of SAFE_REQUEST_FIELDS) {
    if (source?.[key] !== undefined && source[key] !== "") picked[key] = source[key];
  }
  return picked;
};

/**
 * One-line summary of an SDK/Axios error: status, SDK method and the API's own
 * message. Never the stack, the request config or an HTML response body.
 */
export const describeError = (error: any) => {
  const source = error?.originalError ?? error;
  const status = error?.status ?? source?.status ?? source?.response?.status;
  let message: string =
    typeof error === "string"
      ? error
      : source?.data?.errors?.[0]?.message || error?.message || source?.message || String(error);
  if (/<\s*(!doctype|html|head|title|body|h1)\b/i.test(message)) message = "non-JSON (HTML) response";
  return {
    status,
    sdkMethod: source?.sdkMethod,
    message: message.slice(0, 300),
  };
};

// Controllers throw plain strings for game rules ("You already own a plot",
// "Crop is still growing", ...); standardizeError marks the Errors it builds
// from them. An expired session is also expected. Neither is an app failure.
// The rule text can contain another player's name, so it is not logged.
const getRejectionReason = (error: any) => {
  if (typeof error === "string" || error?.isGameRule) return "game rule";
  if (describeError(error).message === "Invalid session token") return "session expired";
  return null;
};

export const errorHandler = ({
  error,
  functionName,
  message,
  req,
  res,
}: {
  error: any;
  functionName: string;
  message: string;
  req?: any;
  res?: any;
}) => {
  try {
    let msg = message;

    const reason = getRejectionReason(error);
    if (reason) {
      console.info(JSON.stringify({ level: "info", event: "rejected", functionName, reason }));
    } else {
      console.error(
        JSON.stringify({
          errorContext: {
            message,
            functionName,
          },
          requestContext: {
            requestId: req?.id,
            ...pickSafeFields(req?.query),
            ...pickSafeFields(req?.body),
          },
          error: describeError(error),
        }),
      );
    }

    if (error?.originalError?.message === "Invalid session token") {
      msg = "You've been gone for awhile! Please refresh the page to keep playing.";
    }

    if (res && !res.headersSent) return res.status(error.status || 500).send({ error, message: msg, success: false });
    return { error };
  } catch (e) {
    console.error("❌ Error printing the logs", e);
    if (res && !res.headersSent) return res.status(500).send({ error: e, message, success: false });
    return { error: e };
  }
};
