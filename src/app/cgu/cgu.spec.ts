import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Cgu } from './cgu';

describe('Cgu', () => {
  let component: Cgu;
  let fixture: ComponentFixture<Cgu>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Cgu]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Cgu);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
