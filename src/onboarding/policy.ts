export const approvalKeys = {
  approveCommunications: 'Sending external communications',
  approvePurchases: 'Making purchases',
  approveAccounts: 'Creating external accounts',
  approvePublishing: 'Publishing public content',
  approveDeletion: 'Deleting important files',
  approvePermissions: 'Changing access permissions',
  approveAppointments: 'Appointing additional employees',
  approveSharing: 'Sharing information with another organization',
  approveAgreements: 'Entering agreements',
}

export const defaultPolicy = {
  aiBudget: 0,
  monthlyBudget: 0,
  maxTransaction: 0,
  maxEmployees: 10,
  spendingEnabled: false,
  ...Object.fromEntries(Object.keys(approvalKeys).map((key) => [key, true])),
}
