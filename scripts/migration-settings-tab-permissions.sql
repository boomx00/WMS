-- Settings: per-tab permissions (lib/settingsTabs.ts) replace the single
-- "Edit settings" (settings.edit). Each tab now has its own
-- "<Tab> tab: view" and "<Tab> tab: edit" checkbox under Settings on
-- /permissions. As decided, nobody keeps the old access: after this only
-- Manager has Settings tabs until they're ticked for other roles.
--
-- The first query lists the roles that had "Edit settings", so you know who
-- to set up again. Then the old grants are removed.
--   docker exec -i wms-db psql -U postgres -d wms_v2 < scripts/migration-settings-tab-permissions.sql
-- PowerShell, local:
--   Get-Content scripts\migration-settings-tab-permissions.sql | docker exec -i wms-db psql -U postgres -d wms_v2

SELECT r.name AS "Roles that had Edit settings"
FROM role_action_permissions p
JOIN roles r ON r.id = p.role_id
WHERE p.action_key = 'settings.edit'
ORDER BY r.name;

DELETE FROM role_action_permissions WHERE action_key = 'settings.edit';
