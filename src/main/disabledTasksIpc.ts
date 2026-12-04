import { channels } from "../shared/bridge";

/** Keep stale clients from reaching the retained, inactive assistant source. */
export function disabledTasksIpc(
  register: (channel: string, handler: (value: unknown) => unknown) => void,
) {
  register(channels.taskState, () => ({
    runId: "",
    phase: "idle",
    step: 0,
    message: "",
  }));
  for (const channel of [
    channels.startTask,
    channels.stopTask,
    channels.pauseTask,
    channels.approve,
    channels.saveKey,
    channels.testModel,
    channels.driverStatus,
    channels.clearHistory,
    channels.chooseVerificationFile,
    channels.windows,
  ])
    register(channel, () => {
      throw Error(
        "This jinav build is launcher-only. Assistant tasks are unavailable.",
      );
    });
}
