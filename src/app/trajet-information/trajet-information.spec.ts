import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TrajetInformation } from './trajet-information';

describe('TrajetInformation', () => {
  let component: TrajetInformation;
  let fixture: ComponentFixture<TrajetInformation>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrajetInformation]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TrajetInformation);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
