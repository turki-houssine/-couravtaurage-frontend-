import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TrajetMap } from './trajet-map';

describe('TrajetMap', () => {
  let component: TrajetMap;
  let fixture: ComponentFixture<TrajetMap>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrajetMap]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrajetMap);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
