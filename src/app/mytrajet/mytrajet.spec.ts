import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Mytrajet } from './mytrajet';

describe('Mytrajet', () => {
  let component: Mytrajet;
  let fixture: ComponentFixture<Mytrajet>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Mytrajet]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Mytrajet);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
