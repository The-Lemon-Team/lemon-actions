import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UNIVERSE_INTERNAL_APPS,
  ProjectariumEngine,
  buildProjectMapSnapshot,
} from '../dist/index.js';

test('buildProjectMapSnapshot counts Projectarium registered stands/apps and internal lemon-universe apps', () => {
  const engine = new ProjectariumEngine();
  engine.registerOrAttach({
    projectSlug: 'lemon-universe',
    projectName: 'Lemon Universe',
    appName: 'Lemon Universe Web UI',
    preferredPort: 4210,
    environment: 'production',
    networkMode: 'lan',
  });
  engine.registerOrAttach({
    projectSlug: 'lemon-universe',
    projectName: 'Lemon Universe',
    appName: 'Lemon Universe API',
    preferredPort: 3010,
    environment: 'production',
    networkMode: 'lan',
  });

  const stands = engine.listProjectsForViewer({ includeAllLocal: true });
  const expectedRegisteredApps = stands.reduce((acc, s) => acc + s.apps.length, 0);

  const snapshot = buildProjectMapSnapshot({ stands });

  assert.equal(snapshot.counts.registeredProjects, stands.length);
  assert.equal(snapshot.counts.registeredApps, expectedRegisteredApps);
  assert.equal(snapshot.counts.universeInternalApps, DEFAULT_UNIVERSE_INTERNAL_APPS.length);
  assert.equal(snapshot.counts.universeRegisteredApps, 2);
  assert.equal(
    snapshot.counts.combinedTrackedApps,
    expectedRegisteredApps + DEFAULT_UNIVERSE_INTERNAL_APPS.length,
  );
  assert.ok(snapshot.counts.totalDependencyVectors > 15);
  assert.ok(snapshot.edges.some((e) => e.kind === 'BUS'));
  assert.ok(snapshot.edges.some((e) => e.kind === 'SDK'));
  assert.ok(snapshot.edges.some((e) => e.kind === 'INTERNAL'));
});

test('buildProjectMapSnapshot supports LAYERED layout with non-zero coordinates for all nodes', () => {
  const engine = new ProjectariumEngine();
  const stands = engine.listProjectsForViewer({ includeAllLocal: true });
  const layered = buildProjectMapSnapshot({ stands, layoutMode: 'LAYERED' });

  assert.equal(layered.layoutMode, 'LAYERED');
  for (const node of layered.nodes) {
    assert.ok(node.x > 0, `node ${node.id} x should be > 0`);
    assert.ok(node.y > 0, `node ${node.id} y should be > 0`);
  }
});
