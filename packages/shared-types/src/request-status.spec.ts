import { isValidRequestTransition, RequestStatus } from './request-status';

describe('isValidRequestTransition', () => {
  it('allows the documented happy-path transitions', () => {
    expect(isValidRequestTransition(RequestStatus.DRAFT, RequestStatus.SUBMITTED)).toBe(true);
    expect(isValidRequestTransition(RequestStatus.SUBMITTED, RequestStatus.UNDER_REVIEW)).toBe(true);
    expect(isValidRequestTransition(RequestStatus.COMPLETED, RequestStatus.PENDING_CUSTOMER_CONFIRMATION)).toBe(
      true,
    );
  });

  it('rejects transitions not in the matrix', () => {
    expect(isValidRequestTransition(RequestStatus.DRAFT, RequestStatus.COMPLETED)).toBe(false);
    expect(isValidRequestTransition(RequestStatus.SUBMITTED, RequestStatus.CLOSED)).toBe(false);
  });

  it('rejects any transition out of a terminal status', () => {
    expect(isValidRequestTransition(RequestStatus.CLOSED, RequestStatus.SUBMITTED)).toBe(false);
    expect(isValidRequestTransition(RequestStatus.CANCELLED, RequestStatus.DRAFT)).toBe(false);
    expect(isValidRequestTransition(RequestStatus.REJECTED, RequestStatus.UNDER_REVIEW)).toBe(false);
  });

  it('allows the Belden "cancel from any non-terminal status" exception', () => {
    expect(isValidRequestTransition(RequestStatus.WORK_IN_PROGRESS, RequestStatus.CANCELLED)).toBe(true);
    expect(isValidRequestTransition(RequestStatus.AWAITING_APPROVAL, RequestStatus.CANCELLED)).toBe(true);
  });

  it('does not allow cancelling a terminal status', () => {
    expect(isValidRequestTransition(RequestStatus.CLOSED, RequestStatus.CANCELLED)).toBe(false);
  });

  it('supports the escalation round-trip', () => {
    expect(isValidRequestTransition(RequestStatus.WORK_IN_PROGRESS, RequestStatus.ESCALATED)).toBe(true);
    expect(isValidRequestTransition(RequestStatus.ESCALATED, RequestStatus.WORK_IN_PROGRESS)).toBe(true);
  });
});
