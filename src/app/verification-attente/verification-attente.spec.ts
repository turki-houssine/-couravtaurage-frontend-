import { ComponentFixture, TestBed } from '@angular/core/testing';

import { VerificationAttente } from './verification-attente';

describe('VerificationAttente', () => {
  let component: VerificationAttente;
  let fixture: ComponentFixture<VerificationAttente>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VerificationAttente]
    })
    .compileComponents();

    fixture = TestBed.createComponent(VerificationAttente);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
