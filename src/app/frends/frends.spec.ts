import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Frends } from './frends';

describe('Frends', () => {
  let component: Frends;
  let fixture: ComponentFixture<Frends>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Frends]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Frends);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
