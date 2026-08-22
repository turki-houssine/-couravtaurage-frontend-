import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TrajetRecherche } from './trajet-recherche';

describe('TrajetRecherche', () => {
  let component: TrajetRecherche;
  let fixture: ComponentFixture<TrajetRecherche>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrajetRecherche]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrajetRecherche);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
