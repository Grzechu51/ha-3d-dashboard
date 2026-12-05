# Project save integrity — local audit stage 1

This checkpoint covers A1 (autosave acknowledgement), A3 (storage preservation)
and A2 (normal session teardown). It does not introduce a recovery subsystem or
change the release version or publication workflow.

## Autosave acknowledgement

Each authored change advances the autosave generation. A successful save only
clears dirty state when its captured generation is still current. The stored
node-count baseline advances after acknowledgement, rather than before a write
that might fail. Hydration, version-preview and populated-to-scaffold guards
still apply.

Page exit and unmount capture an isolated snapshot before the shared scene store
can be replaced. They drain through the same autosave serialization as normal
saves. Repeated exit events do not start concurrent saves. The optional generic
`Editor.onAutoSaveFlushChange` exposes an awaitable flush to embedding hosts;
standalone editors retain local persistence and require no HA dependencies.

## Native lifecycle

The native detach sequence is:

1. `ha3d-panel.disconnectedCallback` invokes the registered native teardown.
2. `session.dispose({ flushScene })` captures the departing configuration,
   stops its debounce/subscription and synchronously captures the autosave flush.
3. React unmount runs the fallback cleanup; repeated dispose returns the same
   promise. The runtime controller disconnects its visualization adapter, which
   does not close Home Assistant's WebSocket transport.
4. Autosave finishes an in-flight write and sends its captured newer snapshot.
   These scene writes use the existing session queue and revision owner.
5. Accepted queued writes finish. Remaining captured configuration is persisted
   on the resulting revision. A failed flush still waits for accepted writes.
6. The session becomes disposed. Errors reject the teardown and are logged;
   they are not reported as a successful save. Reconnecting the same native
   panel waits for its previous teardown before mounting another React app.

Projects and Edit/Dashboard transitions await scene and configuration flushes
before changing the active view/project. Failures keep the current view open.
Project selection is reached through this Projects gate. Stale revisions still
produce conflicts and block further writes until an explicit server reload.

## Unreadable storage

Supported root payloads retain their original raw data. Only the record targeted
by a successful mutation is updated or removed. Unsupported project documents,
unsupported HA configuration and other rejected records remain unchanged in the
exported payload, although they are not available through list/get. Their IDs
remain reserved. Unrecognized root schemas or malformed roots are preserved and
block all mutations before Store save, rather than becoming an empty database.

Mutation locking, expected revisions, admin checks, Store read-back verification
and RAM rollback remain in place. Tests use a controlled Store port around the
real adapter; the actual Home Assistant Store runtime requires a real HA test.

## Hard close, reload and offline: remaining gap

A browser can terminate before an asynchronous WebSocket save is delivered or
acknowledged. `keepalive` does not provide WebSocket delivery guarantees. Native
detach is safe while the transport remains usable; a hard close, reload, process
crash or offline transport can still leave unacknowledged edits without a local
recovery copy. Teardown has no automatic retry over a newer server revision.

A separate small recovery contract could persist a local draft containing:

- `projectId` and the last acknowledged server revision;
- timestamp and generation;
- scene/config identity, content and dirty generations.

On reopening, fetch the HA Store project first. Offer recovery only after
comparing project identity and revision. A changed server revision requires
explicit conflict handling; applying a recovered draft must still use
`expected_revision`. Clear a draft only after the corresponding generation is
acknowledged. This contract is proposed only and is not implemented here.

## Real HA verification still required

Edit immediately before Projects, Dashboard and HA sidebar navigation; repeat
while a scene save is delayed. Change bindings/Menu before the config debounce,
detach/reopen the panel, and verify the same scene/config from a second client.
Verify that a server revision conflict blocks writes. Hard close/offline testing
must account for the unimplemented recovery contract above.
