import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type BackupStatus } from "@/api";

// Copies are also made in the background, so this one is asked again now and then.
const backupsQuery = queryOptions({ queryKey: ["backups"], queryFn: api.backups.status, refetchInterval: 60_000 });

export function useBackups() {
  return useQuery(backupsQuery);
}

export function useBackupActions() {
  const client = useQueryClient();
  const onSuccess = (status: BackupStatus | null) => {
    if (status) client.setQueryData(backupsQuery.queryKey, status);
  };
  return {
    make: useMutation({ mutationFn: api.backups.make, onSuccess }),
    chooseFolder: useMutation({ mutationFn: api.backups.chooseFolder, onSuccess }),
    useDefaultFolder: useMutation({ mutationFn: api.backups.useDefaultFolder, onSuccess }),
    restore: useMutation({ mutationFn: api.backups.restore, onSuccess: () => client.resetQueries() }),
  };
}
