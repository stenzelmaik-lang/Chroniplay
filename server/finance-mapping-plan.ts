import {adjustmentPlan,type AdjustmentState} from './commerce-management-plan.ts';

type MappingRow={id:string;ownerId:string;version:number;body:string};
export type FinanceMappingState=AdjustmentState&{source:MappingRow;sourceHash:string;proposal:MappingRow};
/** A consciously approved opening balance, never an inferred or rounded legacy
 * amount. The old profile is read-only; the new receipt is the mapping marker. */
export function financeMappingPlan(s:FinanceMappingState){
 if(s.accountRevision!==0||s.balanceMinor!==0||s.deltaMinor<=0||s.source.ownerId!==s.ownerId||s.proposal.ownerId!==s.ownerId||!/^[a-f0-9]{64}$/.test(s.sourceHash))throw Error('Eine Übernahme benötigt ein neues Konto und eine eindeutige bestätigte Zuordnung.');
 const proposal=JSON.parse(s.proposal.body);
 if(proposal.context!=='finance-mapping'||proposal.status!=='pending'||proposal.sourceId!==s.source.id||proposal.characterId!==s.characterId||proposal.amountMinor!==s.deltaMinor||proposal.sourceHash!==s.sourceHash||proposal.sourceRevision!==s.source.version)throw Error('Die bestätigte Zuordnung passt nicht zum ursprünglichen Antrag.');
 const plan=adjustmentPlan(s),original=JSON.stringify(plan.receipt);
 const receipt={...plan.receipt,legacyMapping:{sourceRecordId:s.source.id,sourceOwnerId:s.ownerId,sourceHash:s.sourceHash,sourceRevision:s.source.version,proposalId:s.proposal.id}};
 const serialized=JSON.stringify(receipt);
 for(const statement of plan.statements)statement.params=statement.params.map(value=>value===original?serialized:value);
 plan.statements[0].sql+=` AND EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='wirtschaft' AND version=? AND body=?)
  AND EXISTS(SELECT 1 FROM records WHERE id=? AND campaign_id=? AND owner_id=? AND kind='notizen' AND version=? AND body=?)
  AND NOT EXISTS(SELECT 1 FROM commerce_receipts WHERE campaign_id=? AND kind='adjustment' AND json_extract(body,'$.legacyMapping.sourceRecordId')=?)
  AND EXISTS(SELECT 1 FROM members m LEFT JOIN campaign_memberships cm ON cm.user_id=m.id AND cm.campaign_id=? WHERE m.id=? AND ((cm.status='active' AND cm.role IN ('player','campaign_owner','campaign_gm')) OR (cm.user_id IS NULL AND m.campaign_id=? AND m.status='active')))`;
 plan.statements[0].params.push(s.source.id,s.campaignId,s.ownerId,s.source.version,s.source.body,s.proposal.id,s.campaignId,s.ownerId,s.proposal.version,s.proposal.body,s.campaignId,s.source.id,s.campaignId,s.ownerId,s.campaignId);
 return {...plan,receipt};
}
