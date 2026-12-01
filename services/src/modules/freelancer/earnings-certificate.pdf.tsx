import ReactPDFDefault, { renderToBuffer } from "@react-pdf/renderer";
import type { EarningsCertificateData } from "./freelancer.service.js";

const { Document, Page, View, Text, StyleSheet } = ReactPDFDefault;

const styles = StyleSheet.create({
  page: {
    padding: 34,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#242724",
    lineHeight: 1.35,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottom: "2pt solid #242724",
    paddingBottom: 8,
  },
  brand: {
    fontSize: 16,
    fontFamily: "Helvetica-Bold",
  },
  brandSub: {
    fontSize: 6.5,
    color: "#737870",
    marginTop: 8,
  },
  headerContact: {
    fontSize: 7.5,
    color: "#737870",
    textAlign: "right",
  },
  section: { marginTop: 11 },
  salutationSection: { marginTop: 22 },
  paymentsSection: { marginTop: 18 },
  sectionTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  muted: { color: "#737870" },
  spaced: { marginTop: 6 },
  table: {
    marginTop: 5,
    border: "1pt solid #cfd4cb",
    borderRadius: 0,
  },
  tableRow: {
    flexDirection: "row",
    borderBottom: "1pt solid #e2e5df",
  },
  tableRowLast: {
    flexDirection: "row",
  },
  tableLabelCell: {
    width: "34%",
    backgroundColor: "#f3f5f1",
    padding: 5,
    fontFamily: "Helvetica-Bold",
  },
  tableValueCell: {
    width: "66%",
    padding: 5,
  },
  paymentsTable: {
    marginTop: 5,
    border: "1pt solid #cfd4cb",
    borderRadius: 0,
    flexDirection: "row",
  },
  paymentsCol: {
    flex: 1,
    borderLeft: "1pt solid #e2e5df",
  },
  paymentsColFirst: {
    flex: 1,
  },
  paymentsHeader: {
    backgroundColor: "#f3f5f1",
    padding: 5,
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    textAlign: "center",
  },
  paymentsValue: {
    padding: 5,
    textAlign: "center",
    fontSize: 9.5,
  },
  footer: {
    marginTop: 14,
    borderTop: "1pt solid #e2e5df",
    paddingTop: 8,
  },
  footerTitle: { fontFamily: "Helvetica-Bold", fontSize: 7.5, marginBottom: 3 },
  footerText: { fontSize: 7, color: "#737870", lineHeight: 1.3 },
});

// Rands, written as "R 12,345.67" (comma thousands so the PDF reads the same everywhere).
const formatCurrency = (value: number) =>
  `R ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatLongDate = (date: Date) =>
  date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

function ProfileRow({
  label,
  value,
  last,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={last ? styles.tableRowLast : styles.tableRow}>
      <View style={styles.tableLabelCell}>
        <Text>{label}</Text>
      </View>
      <View style={styles.tableValueCell}>
        <Text>{value}</Text>
      </View>
    </View>
  );
}

function EarningsStatementDocument({ data }: { data: EarningsCertificateData }) {
  return (
    <Document title={`CoverPro earnings statement - ${data.freelancerName}`} author="CoverPro">
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <Text style={styles.brand}>CoverPro</Text>
          <Text style={styles.headerContact}>{formatLongDate(data.issuedAt)}</Text>
        </View>

        <View style={styles.salutationSection}>
          <Text style={styles.sectionTitle}>Earnings statement</Text>
          <Text style={styles.spaced}>
            A summary of what {data.freelancerName} earned from approved milestones on CoverPro,
            after CoverPro and TradeSafe fees.
          </Text>
        </View>

        <View style={styles.section}>
          <View style={styles.table}>
            <ProfileRow label="Name" value={data.freelancerName} />
            <ProfileRow label="Title" value={data.professionalTitle} />
            <ProfileRow label="CoverPro profile" value={data.profileUrl} />
            <ProfileRow label="On CoverPro since" value={formatLongDate(data.activeSince)} />
            <ProfileRow label="Location" value={data.location} last />
          </View>
        </View>

        <View style={styles.paymentsSection}>
          <View style={styles.paymentsTable}>
            {data.windows.map((window, index) => (
              <View key={index} style={index === 0 ? styles.paymentsColFirst : styles.paymentsCol}>
                <Text style={styles.paymentsHeader}>{window.label}</Text>
                <Text style={styles.paymentsValue}>{formatCurrency(window.total)}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Generated from CoverPro&apos;s records at the request of the person named above, for
            their own use. It is not signed or certified, and doesn&apos;t guarantee future
            earnings. Pros on CoverPro are independent and not its employees.
          </Text>
        </View>
      </Page>
    </Document>
  );
}

export const renderEarningsCertificatePdf = async (
  data: EarningsCertificateData,
): Promise<Buffer> =>
  renderToBuffer(<EarningsStatementDocument data={data} />);
