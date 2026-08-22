import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TrajetDetaill } from './trajet-detaill';

describe('TrajetDetaill', () => {
  let component: TrajetDetaill;
  let fixture: ComponentFixture<TrajetDetaill>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrajetDetaill]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrajetDetaill);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
