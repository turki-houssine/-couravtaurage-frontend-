import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Newtrajet } from './newtrajet';
import {}

describe('Newtrajet', () => {
  let component: Newtrajet;
  let fixture: ComponentFixture<Newtrajet>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Newtrajet]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Newtrajet);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
