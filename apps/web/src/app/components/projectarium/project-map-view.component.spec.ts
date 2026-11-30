import { TestBed } from '@angular/core/testing';
import { INITIAL_PROJECT_STANDS } from '../../core/services/project-stand.seeds';
import { ProjectMapViewComponent } from './project-map-view.component';
import { buildClientProjectMap } from './project-map.util';

describe('ProjectMapViewComponent', () => {
  it('displays counts for Projectarium stands/apps and internal lemon-universe apps and filters scopes', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectMapViewComponent],
    }).compileComponents();

    const snapshot = buildClientProjectMap(INITIAL_PROJECT_STANDS, 'ORBITAL');
    const fixture = TestBed.createComponent(ProjectMapViewComponent);
    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.detectChanges();

    const projectsCount = fixture.nativeElement.querySelector('[data-testid="count-registered-projects"]')?.textContent?.trim();
    const appsCount = fixture.nativeElement.querySelector('[data-testid="count-registered-apps"]')?.textContent?.trim();
    const universeCount = fixture.nativeElement.querySelector('[data-testid="count-universe-internal-apps"]')?.textContent?.trim();

    expect(Number(projectsCount)).toBe(INITIAL_PROJECT_STANDS.length);
    expect(Number(appsCount)).toBe(snapshot.counts.registeredApps);
    expect(Number(universeCount)).toBe(8);

    // Filter to STANDS only -> hides internal lemon-universe nodes from SVG canvas
    const standsBtn = fixture.nativeElement.querySelector('[data-testid="map-scope-stands"]') as HTMLButtonElement;
    standsBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="map-node-universe:arena"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="map-node-actions"]')).not.toBeNull();

    // Switch to Inventory tab in inspector -> lists internal lemon-universe routes
    const inventoryTab = fixture.nativeElement.querySelector('[data-testid="inspector-tab-inventory"]') as HTMLButtonElement;
    inventoryTab.click();
    fixture.detectChanges();

    const inspectorText = fixture.nativeElement.querySelector('[data-testid="project-map-inspector"]')?.textContent ?? '';
    expect(inspectorText).toContain('/timelines');
    expect(inspectorText).toContain('/proposals');
  });
});
